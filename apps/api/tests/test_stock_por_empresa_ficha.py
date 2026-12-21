"""El stock de la ficha separado por empresa (Abastecimiento, 21-12-2026).

En la tabla de reemplazos y en la tarjeta de Stock, ver si el stock es de Curifor,
Autopartes o Frontera. Los totales no cambian: solo se abren.
"""
from src.models import StockUnificado, Sugerido
from src.services import sugerido_service


def _stock(db, producto, sucursal, stock, origen, bodega="B1"):
    db.add(StockUnificado(tenant_id="curifor", producto=producto, bodega=bodega,
                          sucursal_id=sucursal, stock=stock, origen=origen))


def test_el_grupo_separa_el_stock_por_empresa(db_session):
    db_session.add(Sugerido(tenant_id="curifor", producto="25 DG9Z8100A", sucursal_id="TALCA",
                            reemplazos="15 BE8Z8100A"))
    _stock(db_session, "25 DG9Z8100A", "TALCA", 10, "CURIFOR")
    _stock(db_session, "25 DG9Z8100A", "TALCA", 4, "AUTOPARTES", bodega="B2")
    _stock(db_session, "25 DG9Z8100A", "CD REPUESTOS", 6, None)   # sin origen: Curifor
    _stock(db_session, "15 BE8Z8100A", "CHILLAN VIEJO", 1, "FRONTERA")
    db_session.commit()

    r = sugerido_service.grupo_ventas(db_session, "25 DG9Z8100A")
    por_codigo = {m["producto"]: m for m in r["miembros"]}

    assert por_codigo["25 DG9Z8100A"]["stock_por_sucursal_empresa"] == {
        "TALCA": {"CURIFOR": 10, "AUTOPARTES": 4}, "CD REPUESTOS": {"CURIFOR": 6}}
    assert por_codigo["15 BE8Z8100A"]["stock_por_sucursal_empresa"] == {
        "CHILLAN VIEJO": {"FRONTERA": 1}}
    assert r["total_stock_por_sucursal_empresa"] == {
        "TALCA": {"CURIFOR": 10, "AUTOPARTES": 4}, "CD REPUESTOS": {"CURIFOR": 6},
        "CHILLAN VIEJO": {"FRONTERA": 1}}
    # Cuadra con el total por sucursal de siempre.
    for suc, total in r["total_stock_por_sucursal"].items():
        assert sum(r["total_stock_por_sucursal_empresa"][suc].values()) == total


def test_la_ficha_separa_el_stock_de_la_sucursal_y_del_cd(client, db_session):
    db_session.add(Sugerido(tenant_id="curifor", producto="25 DG9Z8100A", sucursal_id="TALCA",
                            reemplazos="15 BE8Z8100A", stock_activo_suc=16, stock_en_cd=8))
    _stock(db_session, "25 DG9Z8100A", "TALCA", 10, "CURIFOR")
    _stock(db_session, "25 DG9Z8100A", "TALCA", 4, "AUTOPARTES", bodega="B2")
    _stock(db_session, "15 BE8Z8100A", "TALCA", 2, "FRONTERA")
    _stock(db_session, "25 DG9Z8100A", "CD REPUESTOS", 6, "CURIFOR")
    _stock(db_session, "15 BE8Z8100A", "CD REPUESTOS", 2, "AUTOPARTES")
    # Otro producto y otra sucursal no se cuelan.
    _stock(db_session, "25 OTRO", "TALCA", 99, "CURIFOR")
    _stock(db_session, "25 DG9Z8100A", "LINDEROS", 50, "CURIFOR")
    db_session.commit()

    r = client.get("/api/sugerido/25 DG9Z8100A/TALCA")

    assert r.status_code == 200
    d = r.json()
    assert d["stock_activo_suc_empresa"] == {"CURIFOR": 10, "AUTOPARTES": 4, "FRONTERA": 2}
    assert d["stock_en_cd_empresa"] == {"CURIFOR": 6, "AUTOPARTES": 2}
    assert sum(d["stock_activo_suc_empresa"].values()) == d["stock_activo_suc"]
    assert sum(d["stock_en_cd_empresa"].values()) == d["stock_en_cd"]
