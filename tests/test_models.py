from datetime import date

import pytest

from soc_climb import PersonNode


def test_person_node_from_dict_ignores_legacy_decision_node_scope():
    person = PersonNode.from_dict(
        {
            "id": "alice",
            "decision_nodes": [
                {
                    "org": "OpenAI",
                    "role": "Policy",
                    "scope": "global",
                    "start": "2024-01-01",
                    "end": None,
                }
            ],
        }
    )

    decision_node = person.to_dict()["decision_nodes"][0]
    assert decision_node == {
        "org": "OpenAI",
        "role": "Policy",
        "start": "2024-01-01",
        "end": None,
    }
    assert "scope" not in decision_node


def test_person_node_from_dict_migrates_legacy_links_to_family_friends_links():
    person = PersonNode.from_dict(
        {
            "id": "alice",
            "close_connections": ["bob"],
            "family_links": [
                {"person_id": "carol", "relationship": "cousin", "alliance_signal": True}
            ],
        }
    )

    assert sorted((link.person_id, link.relationship) for link in person.family_friends_links) == [
        ("bob", "close_connection"),
        ("carol", "cousin"),
    ]


def test_person_node_round_trips_crm_fields_with_iso_date():
    person = PersonNode.from_dict(
        {
            "id": "founder_1",
            "deal_stage": "diligence",
            "last_contacted": "2026-02-10",
            "next_action": "follow up after demo",
        }
    )

    assert person.deal_stage == "diligence"
    assert person.last_contacted == date(2026, 2, 10)
    assert person.next_action == "follow up after demo"
    assert person.to_dict()["last_contacted"] == "2026-02-10"


def test_person_node_rejects_invalid_last_contacted_date():
    with pytest.raises(ValueError, match="last_contacted must be an ISO date string"):
        PersonNode(id="founder_2", last_contacted="2026-02-40")
