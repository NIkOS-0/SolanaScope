FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Override to use a local/editable sol-core build if needed.
ARG SOL_CORE_SPEC="sol-core @ git+https://github.com/NIkOS-0/sol-core@v0.1.0"

COPY pyproject.toml ./
COPY lens ./lens
# numpy 2.x wheels are built for the x86-64-v2 baseline, which older VPS CPUs lack;
# sol-core only needs numpy>=1.26, so pin 1.x for portability.
RUN pip install "${SOL_CORE_SPEC}" "numpy<2" .

COPY alembic.ini ./
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["uvicorn", "lens.app:app", "--host", "0.0.0.0", "--port", "8000"]
