from app.api.router import MODULE_ROUTERS

# The functional areas of PROJECT_OVERVIEW.md §7 that own HTTP routes.
EXPECTED_PREFIXES = {
    "/identity",
    "/knowledge",
    "/ingestion",
    "/retrieval",
    "/agent",
    "/tickets",
    "/admin",
}


def test_every_module_router_is_mounted() -> None:
    assert {router.prefix for router in MODULE_ROUTERS} == EXPECTED_PREFIXES
