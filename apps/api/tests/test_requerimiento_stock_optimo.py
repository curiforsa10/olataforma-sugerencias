"""Stock optimo en el requerimiento de sucursal (Abastecimiento, 24-12-2026).

El mismo "Stock Optimo" de la ficha: demanda diaria x (5 + plazo) + stock de seguridad,
en la tabla (la sucursal pedida) y en el desglose de "Nacional" (cada sucursal).
"""
from src.models import ProductoCatalogo, StockUnificado, Sugerido
from src.services import requerimiento_service


def _fila(db, producto, sucursal, dd, lt, ss, **kw):
    db.add(Sugerido(tenant_id="curifor", producto=producto, sucursal_id=sucursal,
                    demanda_diaria=dd, lt_efectivo=lt, stock_seguridad=ss, **kw))


def _stock(db, producto, sucursal, stock):
    db.add(StockUnificado(tenant_id="curifor", producto=producto, bodega="B1",
                          sucursal_id=sucursal, stock=stock, origen="CURIFOR"))


def _linea(db, producto, sucursal):
    r = requerimiento_service.analizar(db, sucursal, [{"producto": producto, "cantidad": 1}])
    linea = r["lineas"][0]
    return linea, {f["sucursal_id"]: f for f in linea["por_sucursal"]}


def test_optimo_de_la_sucursal_y_de_cada_una(db_session):
    _fila(db_session, "19 A", "TALCA", 0.2, 5, 2)       # 0,2 x 10 + 2 = 4
    _fila(db_session, "19 A", "LINDEROS", 0.25, 5, 0)   # 2,5 -> 3, como la ficha
    _fila(db_session, "19 A", "CURICO", 0.01, 3, 0)     # 0,08 -> 0
    _fila(db_session, "19 A", "DIEZ DE JULIO", 1, 5, 0)  # sucursal cerrada
    _stock(db_session, "19 A", "TALCA", 7)
    _stock(db_session, "19 A", "RANCAGUA", 1)
    db_session.commit()

    linea, suc = _linea(db_session, "19 A", "TALCA")

    assert linea["stock_optimo"] == 4
    assert suc["TALCA"]["stock_optimo"] == 4
    # Sin stock ni recepcion, pero deberia tener: aparece.
    assert (suc["LINDEROS"]["stock"], suc["LINDEROS"]["stock_optimo"]) == (0, 3)
    # Con stock y sin fila en el modelo: no hay optimo, que no es cero.
    assert suc["RANCAGUA"]["stock_optimo"] is None
    # Optimo cero y sin nada mas que mostrar, o sucursal cerrada: no aparece.
    assert set(suc) == {"TALCA", "LINDEROS", "RANCAGUA"}


def test_sin_venta_en_la_sucursal_no_hay_optimo(db_session):
    _fila(db_session, "19 A", "TALCA", 0.2, 5, 2)
    db_session.commit()
    linea, _ = _linea(db_session, "19 A", "CURICO")
    assert linea["stock_optimo"] is None


def test_pidiendo_un_reemplazo_se_ve_el_optimo_del_grupo(db_session):
    _fila(db_session, "19 NUEVO", "TALCA", 0.2, 5, 2, reemplazos="19 VIEJO")
    db_session.add(ProductoCatalogo(tenant_id="curifor", producto="19 VIEJO"))
    _stock(db_session, "19 VIEJO", "TALCA", 1)
    db_session.commit()
    for codigo in ("19 NUEVO", "19 VIEJO"):
        linea, suc = _linea(db_session, codigo, "TALCA")
        assert linea["stock_optimo"] == 4
        assert suc["TALCA"]["stock_optimo"] == 4


def test_la_ruta_lo_devuelve(client, db_session):
    _fila(db_session, "19 A", "TALCA", 0.2, 5, 2)
    db_session.commit()
    r = client.post("/api/requerimiento/reanalizar", json={
        "sucursal_id": "TALCA", "lineas": [{"producto": "19 A", "cantidad": 1}]})
    assert r.status_code == 200
    linea = r.json()["lineas"][0]
    assert linea["stock_optimo"] == 4
    assert linea["por_sucursal"][0]["stock_optimo"] == 4
