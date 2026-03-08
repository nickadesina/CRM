import json
from pathlib import Path

import pytest
from fastapi import HTTPException

import soc_climb.web as web_module


def _seed_snapshot(path: Path) -> None:
    path.write_text(
        json.dumps(
            {
                "edge_weight_model": "distance_v2",
                "people": [
                    {
                        "id": "founder",
                        "name": "Founder One",
                        "schools": ["Stanford"],
                        "employers": ["Acme"],
                        "decision_nodes": [
                            {
                                "org": "Acme",
                                "role": "CEO",
                                "start": "2024-01-01",
                                "end": None,
                            }
                        ],
                        "family_friends_links": [
                            {
                                "person_id": "mentor",
                                "relationship": "friend",
                                "alliance_signal": True,
                            }
                        ],
                        "deal_stage": "first_meeting",
                        "last_contacted": "2026-02-15",
                        "next_action": "ask for customer references",
                    },
                    {
                        "id": "mentor",
                        "name": "Mentor",
                        "schools": ["Stanford"],
                        "employers": ["Fund X"],
                        "family_friends_links": [],
                    },
                    {
                        "id": "operator",
                        "name": "Operator",
                        "schools": ["Stanford"],
                        "employers": ["Acme"],
                        "decision_nodes": [
                            {
                                "org": "Acme",
                                "role": "VP Product",
                                "start": "2020-01-01",
                                "end": "2023-12-31",
                            }
                        ],
                    },
                    {"id": "angel", "name": "Angel", "schools": ["MIT"], "employers": ["Fund X"]},
                ],
                "edges": [
                    {"source": "founder", "target": "mentor", "weight": 2, "contexts": {}},
                    {"source": "mentor", "target": "founder", "weight": 2, "contexts": {}},
                    {"source": "founder", "target": "operator", "weight": 3, "contexts": {}},
                    {"source": "operator", "target": "founder", "weight": 3, "contexts": {}},
                    {"source": "founder", "target": "angel", "weight": 4, "contexts": {}},
                    {"source": "angel", "target": "founder", "weight": 4, "contexts": {}},
                    {"source": "operator", "target": "angel", "weight": 1, "contexts": {}},
                ],
            }
        ),
        encoding="utf-8",
    )


def test_meeting_prep_endpoint_returns_graph_native_context(tmp_path: Path) -> None:
    snapshot = tmp_path / "graph.json"
    _seed_snapshot(snapshot)

    app = web_module.create_app(snapshot_path=snapshot)
    route = next(
        route
        for route in app.routes
        if getattr(route, "path", None) == "/api/meeting-prep/{person_id}"
    )
    endpoint = route.endpoint

    payload = endpoint("founder", top_n=5)

    assert payload["person"]["deal_stage"] == "first_meeting"
    assert payload["person"]["last_contacted"] == "2026-02-15"
    assert payload["last_contacted"] == "2026-02-15"
    assert payload["next_action"] == "ask for customer references"

    assert payload["history"]["schools"] == ["Stanford"]
    assert payload["history"]["employers"] == ["Acme"]
    assert payload["history"]["decision_nodes"][0]["org"] == "Acme"

    inferred_ids = [entry["person_id"] for entry in payload["strongest_inferred_connections"]]
    assert inferred_ids[0] == "operator"
    assert "mentor" not in inferred_ids

    intro_paths = {entry["target_id"]: entry for entry in payload["intro_paths"]}
    assert "operator" in intro_paths
    assert intro_paths["operator"]["node_ids"][0] == "founder"
    assert intro_paths["operator"]["node_ids"][-1] == "operator"


def test_meeting_prep_endpoint_returns_404_for_unknown_person(tmp_path: Path) -> None:
    snapshot = tmp_path / "graph.json"
    _seed_snapshot(snapshot)

    app = web_module.create_app(snapshot_path=snapshot)
    route = next(
        route
        for route in app.routes
        if getattr(route, "path", None) == "/api/meeting-prep/{person_id}"
    )
    endpoint = route.endpoint

    with pytest.raises(HTTPException, match="Unknown person id"):
        endpoint("missing_person", top_n=5)
