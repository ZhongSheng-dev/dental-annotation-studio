from app.core import config


def test_weight_discovery(tmp_path, monkeypatch):
    key = "SEGMENTANYTOOTH_WEIGHT_DIR"
    monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(config, "ROOT", tmp_path / "backend")
    legacy = tmp_path / "legacy"
    monkeypatch.setattr(config, "LEGACY_WEIGHTS", legacy)
    local = tmp_path / "weights"
    env = tmp_path / ".env"

    def selected():
        return config.Settings(_env_file=env).segmentanytooth_weight_dir

    assert selected() == local
    legacy.mkdir()
    assert selected() == legacy
    sentinel = local / "segmentanytooth_vit_tiny.pt"
    original = type(sentinel).is_file
    monkeypatch.setattr(type(sentinel), "is_file", lambda p: p == sentinel or original(p))
    assert selected() == local
    env.write_text(f"{key}=./custom")
    assert selected() == tmp_path / "custom"
    monkeypatch.setenv(key, str(legacy))
    assert selected() == legacy
