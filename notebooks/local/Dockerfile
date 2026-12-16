# Crop doctor training anywhere with Docker (a lab GPU server, a cloud VM); Kaggle and Colab bring their own environment.
#   docker build -f notebooks/local/Dockerfile -t agros-doctor-train .
#   docker run --gpus all -v ~/.kaggle:/root/.kaggle:ro -v $PWD/.cache:/agros/.cache -v $PWD/out:/out \
#     -e AGROS_ARCH=convnext_t -e AGROS_IMG=288 -e AGROS_EPOCHS_FINE=25 -e AGROS_AUG=field agros-doctor-train mango potato
# Datasets are read from /agros/.cache/datasets/<slug> (fetch them with `kaggle datasets download -d <ref> --unzip`);
# results, ONNX and labels are copied to /out, then: node scripts/ml/promote_doctor.mjs out
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
WORKDIR /agros
COPY notebooks/local/requirements-train.txt /tmp/req.txt
RUN pip install --no-cache-dir -r /tmp/req.txt
COPY notebooks/local/run_doctor_crops.py notebooks/local/run_doctor_crops.py
ENV AGROS_ROOT=/agros AGROS_COPY_TO=/out PYTHONUNBUFFERED=1
ENTRYPOINT ["python", "notebooks/local/run_doctor_crops.py"]
