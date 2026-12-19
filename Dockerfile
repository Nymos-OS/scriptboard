# 배포용 이미지: 화면(React)을 빌드해서 백엔드(FastAPI)가 같은 주소에서 함께 띄운다.
FROM node:24-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY --from=web /web/dist ./static
ENV STATIC_DIR=/app/static PYTHONUNBUFFERED=1
EXPOSE 8000
# 호스팅이 PORT 환경변수로 포트를 알려주면 그걸 쓴다
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
