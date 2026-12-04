package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestExpandAfterAndCycles(t *testing.T) {
	steps := expandAfter([]Step{
		{Name: "power-a", Net: true}, {Name: "power-b", Net: true}, {Name: "glofas", Net: true},
		{Name: "aman", After: []string{"power-*"}},
		{Name: "train", After: []string{"*fetch*", "missing-optional"}},
	})
	if got := strings.Join(steps[3].After, ","); got != "power-a,power-b" {
		t.Fatalf("aman after = %s", got)
	}
	if got := strings.Join(steps[4].After, ","); got != "power-a,power-b,glofas" {
		t.Fatalf("train after = %s", got)
	}
	if err := checkGraph(steps); err != nil {
		t.Fatal(err)
	}
	if err := checkGraph([]Step{{Name: "a", After: []string{"b"}}, {Name: "b", After: []string{"a"}}}); err == nil {
		t.Fatal("cycle not caught")
	}
	if err := checkGraph([]Step{{Name: "a", After: []string{"nope"}}}); err == nil {
		t.Fatal("unknown dependency not caught")
	}
}

func TestRunOrderRetryAndSkip(t *testing.T) {
	dir := t.TempDir()
	flag := filepath.Join(dir, "flaky")
	steps := []Step{
		{Name: "first", Cmd: []string{"sh", "-c", "echo 1 >> " + filepath.Join(dir, "order")}},
		{Name: "second", Cmd: []string{"sh", "-c", "echo 2 >> " + filepath.Join(dir, "order")}, After: []string{"first"}},
		// fails once, then works: retried because it is a network step
		{Name: "flaky", Net: true, Cmd: []string{"sh", "-c", "test -f " + flag + " || { touch " + flag + "; exit 1; }"}},
		{Name: "broken", Cmd: []string{"sh", "-c", "exit 3"}},
		{Name: "needs-broken", Cmd: []string{"true"}, After: []string{"broken"}},
	}
	if err := checkGraph(steps); err != nil {
		t.Fatal(err)
	}
	// the retry backoff is 5 s after the first try; keep it in the test
	res := run(steps, 2, 1, time.Minute, dir)
	by := map[string]Result{}
	for _, r := range res {
		by[r.Name] = r
	}
	if !by["first"].OK || !by["second"].OK {
		t.Fatal("first/second should pass")
	}
	b, _ := os.ReadFile(filepath.Join(dir, "order"))
	if string(b) != "1\n2\n" {
		t.Fatalf("order = %q", b)
	}
	if !by["flaky"].OK || by["flaky"].Tries != 2 {
		t.Fatalf("flaky = %+v", by["flaky"])
	}
	if by["broken"].OK {
		t.Fatal("broken should fail")
	}
	if by["needs-broken"].Skipped == "" {
		t.Fatal("a step after a failed one must be skipped")
	}
	st, _ := os.ReadFile(filepath.Join(dir, "status.log"))
	if !strings.Contains(string(st), "FAIL broken") || !strings.Contains(string(st), "SKIP needs-broken") {
		t.Fatalf("status.log:\n%s", st)
	}
	if !failed(res) {
		t.Fatal("exit status should report the failure")
	}
}
