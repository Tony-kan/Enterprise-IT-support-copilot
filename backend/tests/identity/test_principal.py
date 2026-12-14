from typing import Any

from app.modules.identity.principal import Principal, Role, principal_from_claims

BASE = {"iss": "https://idp.test/realms/relay", "sub": "subject-1"}


def principal(
    claims: dict[str, Any], *, roles_claim: str = "roles", department_claim: str = "department"
) -> Principal:
    return principal_from_claims(
        {**BASE, **claims}, department_claim=department_claim, roles_claim=roles_claim
    )


def test_maps_the_standard_claims() -> None:
    result = principal(
        {
            "preferred_username": "kondwani.phiri",
            "name": "Kondwani Phiri",
            "email": "kondwani.phiri@crdg.example",
            "department": "Information Technology",
            "roles": ["employee", "it_technician"],
        }
    )

    assert result.username == "kondwani.phiri"
    assert result.display_name == "Kondwani Phiri"
    assert result.email == "kondwani.phiri@crdg.example"
    assert result.department == "Information Technology"
    assert result.roles == {Role.EMPLOYEE, Role.IT_TECHNICIAN}


def test_ignores_roles_the_product_does_not_define() -> None:
    result = principal({"roles": ["offline_access", "default-roles-relay", "employee"]})

    assert result.roles == {Role.EMPLOYEE}


def test_a_malformed_roles_claim_grants_nothing() -> None:
    assert principal({"roles": "it_administrator"}).roles == frozenset()
    assert principal({"roles": [{"name": "it_administrator"}]}).roles == frozenset()


def test_no_roles_claim_grants_nothing() -> None:
    assert principal({}).roles == frozenset()


def test_reads_nested_claims_by_dotted_path() -> None:
    result = principal(
        {"realm_access": {"roles": ["it_administrator"]}, "org": {"dept": "Procurement"}},
        roles_claim="realm_access.roles",
        department_claim="org.dept",
    )

    assert result.roles == {Role.IT_ADMINISTRATOR}
    assert result.department == "Procurement"


def test_a_blank_or_non_text_department_is_no_department() -> None:
    assert principal({"department": "  "}).department is None
    assert principal({"department": ["Finance and Accounting"]}).department is None


def test_display_name_falls_back_to_given_and_family_name_then_username() -> None:
    assert principal({"given_name": "Grace", "family_name": "Nyirenda"}).display_name == (
        "Grace Nyirenda"
    )
    assert principal({"preferred_username": "grace.nyirenda"}).display_name == "grace.nyirenda"
    assert principal({}).display_name == "subject-1"
