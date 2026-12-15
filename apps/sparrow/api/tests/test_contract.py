"""The web app's chat contract (`web/src/lib/contract.ts`) against a fresh generation."""

from sparrow.web.contract import CONTRACT_PATH, openapi, typescript


def test_checked_in_contract_matches_the_server() -> None:
    # On a failure, regenerate it: `bunx nx run @sparrow/api:contract`.
    assert CONTRACT_PATH.read_text() == typescript(openapi())
