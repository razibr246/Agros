ONNX Runtime Web 1.29.0 (Microsoft, MIT licence), three files copied unchanged from the npm package onnxruntime-web@1.29.0.
https://github.com/microsoft/onnxruntime
The app's security policy (vercel.json, script-src 'self') does not run scripts from other sites, so the runtime of the phone
models (src/ai/ort.js) is served from here. To update: npm pack onnxruntime-web@<version>, copy the same files, change
ORT_VERSION in src/ai/ort.js, and score the models again.
