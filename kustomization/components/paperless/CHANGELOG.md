# Changelog

## [2.3.3](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.3.2...kustomize-paperless@v2.3.3) (2027-01-02)


### Other Changes

* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to 7cd9286 ([#1657](https://github.com/marinatedconcrete/config/issues/1657)) ([2a04440](https://github.com/marinatedconcrete/config/commit/2a044409486155ea63d8ebca5c357d7ea7f4a503))

## [2.3.2](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.3.1...kustomize-paperless@v2.3.2) (2026-12-23)


### Bug Fixes

* **paperless:** reduce shared CPU request to 25m ([#1555](https://github.com/marinatedconcrete/config/issues/1555)) ([6f70dda](https://github.com/marinatedconcrete/config/commit/6f70ddaef34d70008252f764b12a88c5c208984f))

## [2.3.1](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.3.0...kustomize-paperless@v2.3.1) (2026-12-19)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.6.1 ([#1458](https://github.com/marinatedconcrete/config/issues/1458)) ([9d883f8](https://github.com/marinatedconcrete/config/commit/9d883f8789844ce0add959872361584f34018c52))

## [2.3.0](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.2.3...kustomize-paperless@v2.3.0) (2026-12-11)


### Features

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.6.0 ([#1372](https://github.com/marinatedconcrete/config/issues/1372)) ([fcb1ed1](https://github.com/marinatedconcrete/config/commit/fcb1ed13000d8b62b290a3561e5d548330438ebc))

## [2.2.3](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.2.2...kustomize-paperless@v2.2.3) (2026-12-10)


### Documentation Updates

* link the kustomize-&lt;name&gt;.yml release asset in the component READMEs ([#1190](https://github.com/marinatedconcrete/config/issues/1190)) ([bd58444](https://github.com/marinatedconcrete/config/commit/bd5844482558293e135097a8ae33cb479008cb02))
* name the required components in the component READMEs ([5a218e7](https://github.com/marinatedconcrete/config/commit/5a218e767cf988263f2d49ca1754606120faf69e))

## [2.2.2](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.2.1...kustomize-paperless@v2.2.2) (2026-11-27)


### Bug Fixes

* **paperless:** prevent HTTP probes from creating sessions ([#1161](https://github.com/marinatedconcrete/config/issues/1161)) ([5904ef0](https://github.com/marinatedconcrete/config/commit/5904ef0481034e90e524268e97d79c3493914050))


### Other Changes

* **prettier:** format nested files with Prettier ([#1108](https://github.com/marinatedconcrete/config/issues/1108)) ([c6b6286](https://github.com/marinatedconcrete/config/commit/c6b6286db17cf2ab50a72158933351b8859fc4d9)), closes [#1086](https://github.com/marinatedconcrete/config/issues/1086)

## [2.2.1](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.2.0...kustomize-paperless@v2.2.1) (2026-11-22)


### Bug Fixes

* **paperless:** use a writable Python bytecode cache ([#1070](https://github.com/marinatedconcrete/config/issues/1070)) ([bc5008e](https://github.com/marinatedconcrete/config/commit/bc5008ede9be4c65e7f6dd16b29261512c8766ca))

## [2.2.0](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.1.2...kustomize-paperless@v2.2.0) (2026-11-22)


### Features

* **paperless:** accept the namespace-qualified Service hostname ([#1066](https://github.com/marinatedconcrete/config/issues/1066)) ([69286d7](https://github.com/marinatedconcrete/config/commit/69286d7edaf083cd0fa938d42b88bf342f0ac4e1))

## [2.1.2](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.1.1...kustomize-paperless@v2.1.2) (2026-11-21)


### Bug Fixes

* **paperless:** use localhost for HTTP probe host validation ([#1064](https://github.com/marinatedconcrete/config/issues/1064)) ([50dbdfd](https://github.com/marinatedconcrete/config/commit/50dbdfdba19a722831399cb4f3cae9a95e1d261c))

## [2.1.1](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.1.0...kustomize-paperless@v2.1.1) (2026-11-19)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.5.1 ([#1055](https://github.com/marinatedconcrete/config/issues/1055)) ([fbb5672](https://github.com/marinatedconcrete/config/commit/fbb56725be8f137c58c27d835fed469c04c2618e))

## [2.1.0](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v2.0.0...kustomize-paperless@v2.1.0) (2026-11-17)


### Features

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.5.0 ([#1049](https://github.com/marinatedconcrete/config/issues/1049)) ([1c9e2c0](https://github.com/marinatedconcrete/config/commit/1c9e2c06278189cc3046eda0aa3b7716c0dd68f2))

## [2.0.0](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.9...kustomize-paperless@v2.0.0) (2026-11-13)


### ⚠ BREAKING CHANGES

* **paperless:** Each node must support user namespaces, and each volume must support idmapped mounts.  Move patches for the samba Deployment to the samba container of the paperless StatefulSet, and use a strategic merge patch that names the container.  Change patches for the paperless-scans PVC to paperless-consume.  Add printer_samba_password to paperless-secrets if it is missing.  If a NetworkPolicy selects the paperless pod for ingress, allow the port named smb.  A NetworkPolicy matches the port of the pod, so a rule for TCP port 445 does not match.  The README shows the upgrade steps.

### Features

* **paperless:** run samba in the paperless pod in a user namespace ([#1035](https://github.com/marinatedconcrete/config/issues/1035)) ([50fff92](https://github.com/marinatedconcrete/config/commit/50fff92393395c69cb96d9bc16b9e0a132f4df94))

## [1.2.9](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.8...kustomize-paperless@v1.2.9) (2026-11-06)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.4.2 ([#979](https://github.com/marinatedconcrete/config/issues/979)) ([cb9cd2e](https://github.com/marinatedconcrete/config/commit/cb9cd2ecf34dd70018a6db4d8575d86c60582b09))

## [1.2.8](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.7...kustomize-paperless@v1.2.8) (2026-11-01)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.4.1 ([#966](https://github.com/marinatedconcrete/config/issues/966)) ([217b36c](https://github.com/marinatedconcrete/config/commit/217b36c9723ecdf2a1472cc081808d82e3167f47))

## [1.2.7](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.6...kustomize-paperless@v1.2.7) (2026-10-23)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.3.4 ([#944](https://github.com/marinatedconcrete/config/issues/944)) ([faa547e](https://github.com/marinatedconcrete/config/commit/faa547e39d5d7668ae545c23e68d414b302bf1a5))

## [1.2.6](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.5...kustomize-paperless@v1.2.6) (2026-10-21)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.3.3 ([#934](https://github.com/marinatedconcrete/config/issues/934)) ([0352fae](https://github.com/marinatedconcrete/config/commit/0352faebdf85815abb0dbfd892e23cab3a70c922))

## [1.2.5](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.4...kustomize-paperless@v1.2.5) (2026-10-17)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.3.2 ([#919](https://github.com/marinatedconcrete/config/issues/919)) ([20005a5](https://github.com/marinatedconcrete/config/commit/20005a5518b73e9b1166c7fd9a9f7658e04f1b01))

## [1.2.4](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.3...kustomize-paperless@v1.2.4) (2026-10-16)


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))


### Other Changes

* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to 31b90ea ([#862](https://github.com/marinatedconcrete/config/issues/862)) ([e67013f](https://github.com/marinatedconcrete/config/commit/e67013fe7ffb9d9da2c3eb49bf4c1dd8704dc5ac))

## [1.2.3](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.2...kustomize-paperless@v1.2.3) (2026-09-06)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.1.3 ([#871](https://github.com/marinatedconcrete/config/issues/871)) ([bb96309](https://github.com/marinatedconcrete/config/commit/bb963092959ce363302a621117164033d51e142e))

## [1.2.2](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.1...kustomize-paperless@v1.2.2) (2026-09-03)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v3.1.2 ([#866](https://github.com/marinatedconcrete/config/issues/866)) ([94833fd](https://github.com/marinatedconcrete/config/commit/94833fd1a420bb69872d454189e474b01be6bcf2))

## [1.2.1](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.2.0...kustomize-paperless@v1.2.1) (2026-08-15)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.20.15 ([#846](https://github.com/marinatedconcrete/config/issues/846)) ([e7e0932](https://github.com/marinatedconcrete/config/commit/e7e09326da9f125c3c49845fccad6cdb69a9ff8d))

## [1.2.0](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.7...kustomize-paperless@v1.2.0) (2026-03-15)


### Features

* add paperless startup probe ([#652](https://github.com/marinatedconcrete/config/issues/652)) ([1498464](https://github.com/marinatedconcrete/config/commit/1498464bbc489eb2f640ca50acc416f6637348c5))


### Other Changes

* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to 3984f93 ([c031914](https://github.com/marinatedconcrete/config/commit/c031914f95b188e8f067a7f817ec71ad17f6f0de))
* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to cf0d36d ([960d598](https://github.com/marinatedconcrete/config/commit/960d598fc7259edf940496f727ba8813a6b4f8b8))

## [1.1.7](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.6...kustomize-paperless@v1.1.7) (2025-12-04)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.20.0 ([#546](https://github.com/marinatedconcrete/config/issues/546)) ([5e8baca](https://github.com/marinatedconcrete/config/commit/5e8baca9dc705808474331b5a73a9b0c005b1ed3))
* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to 763db87 ([ef29db9](https://github.com/marinatedconcrete/config/commit/ef29db90347f177323cd09787368ee01774c60e6))

## [1.1.6](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.5...kustomize-paperless@v1.1.6) (2025-11-16)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.19.6 ([2ee0997](https://github.com/marinatedconcrete/config/commit/2ee0997e75078e33e249da5c35013efe629278a1))

## [1.1.5](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.4...kustomize-paperless@v1.1.5) (2025-11-09)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.19.1 ([#528](https://github.com/marinatedconcrete/config/issues/528)) ([9f749d9](https://github.com/marinatedconcrete/config/commit/9f749d93135785f8a19ed6d8a7697c460c6f603c))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.19.2 ([a17e5ac](https://github.com/marinatedconcrete/config/commit/a17e5ac54b44fbc42ae90de2b737e1fdafc7dd6c))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.19.3 ([e05d59c](https://github.com/marinatedconcrete/config/commit/e05d59cb81182a7f669f0f6949b7b9b141aa6fdf))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.19.4 ([5eb0924](https://github.com/marinatedconcrete/config/commit/5eb0924a01eac2edde4613455b12033055f5ca9c))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.19.5 ([040d2fb](https://github.com/marinatedconcrete/config/commit/040d2fb7b8fe5fca355b444a8d5aace473deb311))
* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to 4c78ce2 ([fcb96e4](https://github.com/marinatedconcrete/config/commit/fcb96e46c307392a9f276a6e00065dad99bed66e))

## [1.1.4](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.3...kustomize-paperless@v1.1.4) (2025-09-08)


### Other Changes

* **main:** release kustomize-paperless 1.1.3 ([#489](https://github.com/marinatedconcrete/config/issues/489)) ([52f3633](https://github.com/marinatedconcrete/config/commit/52f3633235e7adaba1bd5b081d27033f663a0600))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.18.4 ([96b9031](https://github.com/marinatedconcrete/config/commit/96b9031d4de0f660829f4f18c08ea56483a94c91))

## [1.1.3](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.2...kustomize-paperless@v1.1.3) (2025-09-06)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.18.3 ([70f1ab2](https://github.com/marinatedconcrete/config/commit/70f1ab2669027c1de8284c34f54bfb029a889dec))
* **package:** update ghcr.io/servercontainers/samba:smbd-only-latest docker digest to 3853c44 ([cf6635b](https://github.com/marinatedconcrete/config/commit/cf6635b53bd24217d960c16bbab1330cf5c43c94))

## [1.1.2](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.1...kustomize-paperless@v1.1.2) (2025-08-30)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.18.2 ([bf373e7](https://github.com/marinatedconcrete/config/commit/bf373e7d545b793e8edeb2940da81cde27610697))

## [1.1.1](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.1.0...kustomize-paperless@v1.1.1) (2025-08-20)


### Documentation Updates

* show kube-vip patch for paperless ([#435](https://github.com/marinatedconcrete/config/issues/435)) ([fdd4fbf](https://github.com/marinatedconcrete/config/commit/fdd4fbf113b6bfa423a32e291659bdab77f9e38e))


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.18.0 ([#471](https://github.com/marinatedconcrete/config/issues/471)) ([2a9d216](https://github.com/marinatedconcrete/config/commit/2a9d216cefe2eb530c9952c7817f04f5d28af00f))

## [1.1.0](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.0.3...kustomize-paperless@v1.1.0) (2025-07-05)


### Features

* **paperless:** integrate samba upload resources ([#419](https://github.com/marinatedconcrete/config/issues/419)) ([553691f](https://github.com/marinatedconcrete/config/commit/553691fc8629d4a90024e75445e40138805a7b02))


### Bug Fixes

* Update filename format ([#431](https://github.com/marinatedconcrete/config/issues/431)) ([2db2439](https://github.com/marinatedconcrete/config/commit/2db2439e9bf2fb38f1eb53baf1ba225d22b6033f))

## [1.0.3](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.0.2...kustomize-paperless@v1.0.3) (2025-07-04)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.17.1 ([#393](https://github.com/marinatedconcrete/config/issues/393)) ([9f694b7](https://github.com/marinatedconcrete/config/commit/9f694b7eb5d33642a74efc595536beeffa94e387))

## [1.0.2](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.0.1...kustomize-paperless@v1.0.2) (2025-04-25)


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.15.3 ([3e10797](https://github.com/marinatedconcrete/config/commit/3e10797a4844ed991502664999436d35b50c6a88))

## [1.0.1](https://github.com/marinatedconcrete/config/compare/kustomize-paperless@v1.0.0...kustomize-paperless@v1.0.1) (2025-04-15)


### Documentation Updates

* Add and Standardize Badging ([#278](https://github.com/marinatedconcrete/config/issues/278)) ([9f21755](https://github.com/marinatedconcrete/config/commit/9f21755bdeaa287887215ca76586aa070d17656e))


### Other Changes

* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.15.1 ([#310](https://github.com/marinatedconcrete/config/issues/310)) ([0d7fbad](https://github.com/marinatedconcrete/config/commit/0d7fbad9b812e31fee7a2c1e7aa2fce1b0d8e41c))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.15.2 ([0d8d50a](https://github.com/marinatedconcrete/config/commit/0d8d50a62662d33d3973dcc325ec5ff3e11b00b4))

## 1.0.0 (2025-02-15)


### Documentation Updates

* document how to use paperless with a versioned package ([0775eaf](https://github.com/marinatedconcrete/config/commit/0775eaff36b7bc00ec721ba3987d5168d48f40fb))


### Other Changes

* **deps:** pin paperless images ([a2ebafb](https://github.com/marinatedconcrete/config/commit/a2ebafb7c0f564b03ba30c6696e0ca7d85f570c1))
* **format:** re-organize component ([8647df9](https://github.com/marinatedconcrete/config/commit/8647df9f91466470a96c7827aeefd7b92f4c9e9e))
* **package:** update ghcr.io/paperless-ngx/paperless-ngx docker tag to v2.14.7 ([#240](https://github.com/marinatedconcrete/config/issues/240)) ([64669d7](https://github.com/marinatedconcrete/config/commit/64669d777e50eebe8d277c1d15e12b609c9d808c))
