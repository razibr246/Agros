// Command refresh runs the daily data refresh (the steps of scripts/refresh-data.sh, listed in steps.json) as a
// dependency graph: steps whose inputs are ready run in parallel, network steps are retried with backoff, every step
// has a time limit, and one failing source does not stop the others. It writes the same files as the shell script:
// one log per step in .cache/refresh/<step>.log and one line per step in .cache/refresh/status.log. Exit code 1 if any
// step failed. Standard library only.
//
//	go run ./tools/refresh                 # daily set
//	go run ./tools/refresh -full           # also the long MODIS per-field and trend pulls
//	go run ./tools/refresh -dry            # print the plan, run nothing
//	go run ./tools/refresh -only power-dhamrai,glofas
//
// Keys come from .env.local (or the environment, as in CI) and are passed to the steps; they are never printed.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type Step struct {
	Name     string   `json:"name"`
	Each     string   `json:"each,omitempty"`
	Cmd      []string `json:"cmd"`
	After    []string `json:"after,omitempty"`
	Net      bool     `json:"net,omitempty"`
	Full     bool     `json:"full,omitempty"`
	NeedsEnv string   `json:"needsEnv,omitempty"`
}

type Plan struct {
	Steps []Step `json:"steps"`
}

type Result struct {
	Name     string
	OK       bool
	Skipped  string
	Tries    int
	Duration time.Duration
}

func main() {
	root := flag.String("root", ".", "Agros repository root")
	jobs := flag.Int("jobs", 4, "steps run at once")
	retries := flag.Int("retries", 2, "extra tries for network steps")
	timeout := flag.Duration("timeout", 20*time.Minute, "time limit per try")
	full := flag.Bool("full", false, "include the long pulls")
	dry := flag.Bool("dry", false, "print the plan only")
	only := flag.String("only", "", "comma-separated step names to run (their 'after' are ignored)")
	flag.Parse()

	if err := os.Chdir(*root); err != nil {
		fatal(err)
	}
	loadEnvFile(".env.local")
	plan, err := loadPlan(filepath.Join("tools", "refresh", "steps.json"), *full)
	if err != nil {
		fatal(err)
	}
	if *only != "" {
		plan = pick(plan, strings.Split(*only, ","))
	}
	if err := checkGraph(plan); err != nil {
		fatal(err)
	}
	if *dry {
		for _, s := range plan {
			fmt.Printf("%-16s after %-30s %s\n", s.Name, strings.Join(s.After, ","), strings.Join(s.Cmd, " "))
		}
		return
	}
	logDir := filepath.Join(".cache", "refresh")
	if err := os.MkdirAll(logDir, 0o755); err != nil {
		fatal(err)
	}
	res := run(plan, *jobs, *retries, *timeout, logDir)
	if failed(res) {
		os.Exit(1)
	}
}

func fatal(err error) { fmt.Fprintln(os.Stderr, "refresh:", err); os.Exit(2) }

// loadEnvFile sets KEY=VALUE lines from a dotenv file without overriding what the environment already has.
func loadEnvFile(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(strings.TrimPrefix(line, "export "), "=")
		if !ok {
			continue
		}
		k, v = strings.TrimSpace(k), strings.Trim(strings.TrimSpace(v), `"'`)
		if _, set := os.LookupEnv(k); !set {
			os.Setenv(k, v)
		}
	}
}

type upazila struct{ id, lat, lon string }

// upazilas reads each climate file's provenance point, as refresh-data.sh does with node.
func upazilas() ([]upazila, error) {
	files, _ := filepath.Glob(filepath.Join("src", "data", "climate", "climate_*.json"))
	sort.Strings(files)
	var out []upazila
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			return nil, err
		}
		var j struct {
			Provenance struct {
				Lat json.Number `json:"lat"`
				Lon json.Number `json:"lon"`
			} `json:"provenance"`
		}
		if err := json.Unmarshal(b, &j); err != nil {
			return nil, fmt.Errorf("%s: %w", f, err)
		}
		id := strings.TrimSuffix(strings.TrimPrefix(filepath.Base(f), "climate_"), ".json")
		out = append(out, upazila{id, j.Provenance.Lat.String(), j.Provenance.Lon.String()})
	}
	return out, nil
}

func loadPlan(path string, full bool) ([]Step, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var p Plan
	if err := json.Unmarshal(b, &p); err != nil {
		return nil, err
	}
	py := os.Getenv("PYTHON")
	if py == "" {
		py = "python3"
	}
	var out []Step
	for _, s := range p.Steps {
		if s.Full && !full {
			continue
		}
		if s.NeedsEnv != "" && os.Getenv(s.NeedsEnv) == "" {
			continue
		}
		if s.Each == "UPAZILAS" {
			us, err := upazilas()
			if err != nil {
				return nil, err
			}
			for _, u := range us {
				r := strings.NewReplacer("{u}", u.id, "{lat}", u.lat, "{lon}", u.lon, "{py}", py)
				c := s
				c.Name, c.Each, c.Cmd = r.Replace(s.Name), "", replaceAll(s.Cmd, r)
				out = append(out, c)
			}
			continue
		}
		s.Cmd = replaceAll(s.Cmd, strings.NewReplacer("{py}", py))
		out = append(out, s)
	}
	return expandAfter(out), nil
}

func replaceAll(xs []string, r *strings.Replacer) []string {
	out := make([]string, len(xs))
	for i, x := range xs {
		out[i] = r.Replace(x)
	}
	return out
}

// expandAfter turns patterns in "after" into step names: "power-*" is every power step, "*fetch*" every network step.
// A pattern that matches nothing (an optional step left out) is dropped.
func expandAfter(steps []Step) []Step {
	for i, s := range steps {
		var deps []string
		seen := map[string]bool{}
		for _, a := range s.After {
			for _, t := range steps {
				if t.Name == s.Name {
					continue
				}
				m := t.Name == a
				if a == "*fetch*" {
					m = t.Net
				} else if strings.HasSuffix(a, "*") {
					m = strings.HasPrefix(t.Name, strings.TrimSuffix(a, "*"))
				}
				if m && !seen[t.Name] {
					seen[t.Name] = true
					deps = append(deps, t.Name)
				}
			}
		}
		steps[i].After = deps
	}
	return steps
}

func pick(steps []Step, names []string) []Step {
	want := map[string]bool{}
	for _, n := range names {
		want[strings.TrimSpace(n)] = true
	}
	var out []Step
	for _, s := range steps {
		if want[s.Name] {
			s.After = nil
			out = append(out, s)
		}
	}
	return out
}

// checkGraph refuses unknown dependencies and cycles, so a bad steps.json fails before anything runs.
func checkGraph(steps []Step) error {
	idx := map[string]int{}
	for i, s := range steps {
		if _, dup := idx[s.Name]; dup {
			return fmt.Errorf("step %q listed twice", s.Name)
		}
		idx[s.Name] = i
	}
	state := make([]int, len(steps)) // 0 new, 1 visiting, 2 done
	var visit func(i int) error
	visit = func(i int) error {
		if state[i] == 1 {
			return fmt.Errorf("cycle through %q", steps[i].Name)
		}
		if state[i] == 2 {
			return nil
		}
		state[i] = 1
		for _, d := range steps[i].After {
			j, ok := idx[d]
			if !ok {
				return fmt.Errorf("%q waits for unknown step %q", steps[i].Name, d)
			}
			if err := visit(j); err != nil {
				return err
			}
		}
		state[i] = 2
		return nil
	}
	for i := range steps {
		if err := visit(i); err != nil {
			return err
		}
	}
	return nil
}

// run starts every step whose dependencies are done, at most `jobs` at once. A step whose dependency failed is skipped
// (its inputs would be stale), and that is written to the status log too.
func run(steps []Step, jobs, retries int, timeout time.Duration, logDir string) []Result {
	status, err := os.Create(filepath.Join(logDir, "status.log"))
	if err != nil {
		fatal(err)
	}
	defer status.Close()
	var mu sync.Mutex
	done := map[string]*Result{}
	results := []Result{}
	record := func(r Result) {
		mu.Lock()
		defer mu.Unlock()
		done[r.Name] = &r
		results = append(results, r)
		line := ""
		switch {
		case r.Skipped != "":
			line = fmt.Sprintf("SKIP %s (%s)", r.Name, r.Skipped)
		case r.OK:
			line = fmt.Sprintf("ok   %s %ds", r.Name, int(r.Duration.Seconds()))
		default:
			line = fmt.Sprintf("FAIL %s %ds after %d tries (see %s/%s.log)", r.Name, int(r.Duration.Seconds()), r.Tries, logDir, r.Name)
		}
		if r.Tries > 1 && r.OK {
			line += fmt.Sprintf(" (%d tries)", r.Tries)
		}
		fmt.Fprintln(status, line)
		fmt.Println(line)
	}

	sem := make(chan struct{}, max(1, jobs))
	var wg sync.WaitGroup
	started := map[string]bool{}
	for {
		mu.Lock()
		var ready []Step
		pending := 0
		for _, s := range steps {
			if started[s.Name] {
				continue
			}
			pending++
			ok, blocked := true, ""
			for _, d := range s.After {
				r := done[d]
				if r == nil {
					ok = false
					break
				}
				if !r.OK {
					blocked = d
				}
			}
			if ok {
				started[s.Name] = true
				if blocked != "" {
					mu.Unlock()
					record(Result{Name: s.Name, Skipped: "needs " + blocked + ", which did not finish"})
					mu.Lock()
					continue
				}
				ready = append(ready, s)
			}
		}
		running := len(started) - len(done)
		mu.Unlock()
		if pending == 0 && running <= 0 {
			break
		}
		for _, s := range ready {
			wg.Add(1)
			go func(s Step) {
				defer wg.Done()
				sem <- struct{}{}
				defer func() { <-sem }()
				record(runStep(s, retries, timeout, logDir))
			}(s)
		}
		time.Sleep(200 * time.Millisecond)
	}
	wg.Wait()
	return results
}

func runStep(s Step, retries int, timeout time.Duration, logDir string) Result {
	t0 := time.Now()
	tries := 1
	if s.Net {
		tries += retries
	}
	logf, err := os.Create(filepath.Join(logDir, s.Name+".log"))
	if err != nil {
		return Result{Name: s.Name, Tries: 0, Duration: time.Since(t0)}
	}
	defer logf.Close()
	for t := 1; t <= tries; t++ {
		ctx, cancel := context.WithTimeout(context.Background(), timeout)
		cmd := exec.CommandContext(ctx, s.Cmd[0], s.Cmd[1:]...)
		cmd.Stdout, cmd.Stderr, cmd.Env = logf, logf, os.Environ()
		fmt.Fprintf(logf, "== try %d: %s\n", t, strings.Join(s.Cmd, " "))
		err := cmd.Run()
		timedOut := errors.Is(ctx.Err(), context.DeadlineExceeded)
		cancel()
		if err == nil {
			return Result{Name: s.Name, OK: true, Tries: t, Duration: time.Since(t0)}
		}
		if timedOut {
			fmt.Fprintf(logf, "== try %d timed out after %s\n", t, timeout)
		} else {
			fmt.Fprintf(logf, "== try %d failed: %v\n", t, err)
		}
		if t < tries {
			time.Sleep(time.Duration(t*t) * 5 * time.Second)
		}
	}
	return Result{Name: s.Name, Tries: tries, Duration: time.Since(t0)}
}

func failed(rs []Result) bool {
	for _, r := range rs {
		if !r.OK {
			return true
		}
	}
	return false
}
