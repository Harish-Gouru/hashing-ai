# Production image for the backend.
FROM python:3.13-slim

# Do not write .pyc files, and show logs right away.
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

WORKDIR /app

# Install the packages first, so Docker can reuse this step when only code changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Run as a normal user, not as root.
RUN useradd --create-home appuser
USER appuser

EXPOSE 8000
# No --reload in production.
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
