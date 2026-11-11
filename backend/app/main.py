from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.database import init_db
from app.modules.instruction_integrity.exceptions import IntegrityModuleException
from app.modules.instruction_integrity.router import router as integrity_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database tables on application startup
    init_db()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="Payment-Instruction Integrity service for PayPal Hackathon",
    lifespan=lifespan,
)

# Cross-Origin Request configuration (configured for React / Vite frontends)
origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "*",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==============================================================================
# Consistent Global Error Handlers: {"error": code, "message": text}
# ==============================================================================
@app.exception_handler(IntegrityModuleException)
async def integrity_module_exception_handler(request: Request, exc: IntegrityModuleException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.error_code, "message": exc.message},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    if isinstance(exc.detail, dict):
        content = dict(exc.detail)
        if "error" not in content:
            content["error"] = f"HTTP_{exc.status_code}"
        if "message" not in content:
            content["message"] = str(exc.detail)
        return JSONResponse(status_code=exc.status_code, content=content)
    else:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": f"HTTP_{exc.status_code}", "message": str(exc.detail)},
        )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    error_messages = []
    for err in exc.errors():
        field = err["loc"][-1] if err.get("loc") else "payload"
        msg = err.get("msg", "Invalid value")
        error_messages.append(f"{field}: {msg}")

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "VALIDATION_ERROR",
            "message": "; ".join(error_messages) or "Request validation error.",
        },
    )


# Health check endpoint
@app.get("/health", tags=["System"])
def health_check():
    """
    Service health check endpoint.
    Used for platform uptime verification and container readiness probes.
    """
    return {
        "status": "ok",
        "module": "payment_instruction_integrity",
        "environment": settings.ENVIRONMENT,
    }


# Mount module routers with /api/v1 prefix -> /api/v1/integrity/...
app.include_router(integrity_router, prefix=settings.API_V1_PREFIX)

# Mount temporary development stubs when ENABLE_DEV_STUBS=true
if settings.ENABLE_DEV_STUBS:
    from app.dev_stubs.execute_stub import router as dev_stubs_router
    app.include_router(dev_stubs_router, prefix=settings.API_V1_PREFIX)
