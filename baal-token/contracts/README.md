# contracts

[baal-vesting/](baal-vesting/) is the only program here: a purpose-built vesting program, **NOT AUDITED, NOT DEPLOYED**, kept local until every item of the [release gate](../docs/07-deployment/vesting-program-release-gate.md) is met. The BAAL token itself still uses the standard SPL Token program and no custom code ([ADR-004](../docs/01-architecture/adr/ADR-004-no-custom-program-v1.md)).

Adding another program requires a new ADR, an independent audit and a decision on upgrade authority ([ADR-014](../docs/01-architecture/adr/ADR-014-vesting-program-upgrade-authority.md)).
