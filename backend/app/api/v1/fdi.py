from fastapi import APIRouter
from ...core.fdi_catalog import FDI_CATALOG

router = APIRouter()


@router.get("/fdi/catalog")
def catalog():
    return list(FDI_CATALOG.values())
