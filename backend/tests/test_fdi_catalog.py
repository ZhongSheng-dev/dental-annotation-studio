from app.core.fdi_catalog import FDI_CATALOG


def test_catalog(client):
    entries = client.get("fdi/catalog").json()
    assert len(entries) == 52
    assert set(FDI_CATALOG) == {10*q+i for q in range(1, 9)
                               for i in range(1, 9 if q < 5 else 6)}
    for entry in entries:
        q = entry["fdi"] // 10
        assert entry["quadrant"] == q
        assert entry["patient_side"] == ("right" if q in [1, 4, 5, 8] else "left")
        assert entry["arch"] == ("upper" if q in [1, 2, 5, 6] else "lower")
        assert entry["dentition"] == ("permanent" if q < 5 else "deciduous")
        assert entry["zh_tw"] and entry["en"]
    assert FDI_CATALOG[16]["zh_tw"] == "右上第一大臼齒"
    assert FDI_CATALOG[75]["en"] == "Lower left deciduous second molar"
