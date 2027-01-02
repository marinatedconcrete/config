# Changelog

## [2.0.10](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.9...kustomize-mosquitto@v2.0.10) (2027-01-02)


### Bug Fixes

* mount the script ConfigMaps read-only with mode 0555 ([#1645](https://github.com/marinatedconcrete/config/issues/1645)) ([bf2f62c](https://github.com/marinatedconcrete/config/commit/bf2f62c34087a0f04ab282430031ae2d3779e259))

## [2.0.9](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.8...kustomize-mosquitto@v2.0.9) (2026-12-17)


### Bug Fixes

* **mosquitto:** lower the CPU request to 25m ([#1410](https://github.com/marinatedconcrete/config/issues/1410)) ([57b90e1](https://github.com/marinatedconcrete/config/commit/57b90e1b2dd09c1a7d1256e898cbe5ad92857117))

## [2.0.8](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.7...kustomize-mosquitto@v2.0.8) (2026-12-08)


### Bug Fixes

* **mosquitto:** rebuild password.conf from the Secret on each start [scanner] ([#1261](https://github.com/marinatedconcrete/config/issues/1261)) ([3898998](https://github.com/marinatedconcrete/config/commit/38989983162922426bcf8fc8af0e41dcea06ff46))


### Documentation Updates

* link the kustomize-&lt;name&gt;.yml release asset in the component READMEs ([#1190](https://github.com/marinatedconcrete/config/issues/1190)) ([bd58444](https://github.com/marinatedconcrete/config/commit/bd5844482558293e135097a8ae33cb479008cb02))
* name the required components in the component READMEs ([5a218e7](https://github.com/marinatedconcrete/config/commit/5a218e767cf988263f2d49ca1754606120faf69e))

## [2.0.7](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.6...kustomize-mosquitto@v2.0.7) (2026-10-16)


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))

## [2.0.6](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.5...kustomize-mosquitto@v2.0.6) (2026-04-25)


### Other Changes

* **package:** update eclipse-mosquitto:2.0.22 docker digest to 914f529 ([#685](https://github.com/marinatedconcrete/config/issues/685)) ([db654bd](https://github.com/marinatedconcrete/config/commit/db654bd5b282680abfcf9096ad0b1a0670f268fd))

## [2.0.5](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.4...kustomize-mosquitto@v2.0.5) (2026-03-08)


### Other Changes

* **package:** update eclipse-mosquitto:2.0.22 docker digest to 6852da9 ([#635](https://github.com/marinatedconcrete/config/issues/635)) ([43ae042](https://github.com/marinatedconcrete/config/commit/43ae04214307e65c632d4e73f6db8e8930193a22))

## [2.0.4](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.3...kustomize-mosquitto@v2.0.4) (2025-12-03)


### Other Changes

* **package:** update eclipse-mosquitto:2.0.22 docker digest to 077fe4f ([6bca391](https://github.com/marinatedconcrete/config/commit/6bca3917a83936fcb1c67daac5e344b558e29c80))

## [2.0.3](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.2...kustomize-mosquitto@v2.0.3) (2025-10-09)


### Other Changes

* **package:** update eclipse-mosquitto:2.0.22 docker digest to fd9982f ([5b12936](https://github.com/marinatedconcrete/config/commit/5b12936c6affb75de48dd92e221c37745adf7357))

## [2.0.2](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.1...kustomize-mosquitto@v2.0.2) (2025-07-17)


### Other Changes

* **package:** update eclipse-mosquitto docker tag to v2.0.22 ([74b9138](https://github.com/marinatedconcrete/config/commit/74b91386c9be8e948036318936226adb66b773e3))
* **package:** update eclipse-mosquitto:2.0.22 docker digest to d219d3a ([237c786](https://github.com/marinatedconcrete/config/commit/237c78674e8d43da0d172a074805a4b18753a62c))

## [2.0.1](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v2.0.0...kustomize-mosquitto@v2.0.1) (2025-04-24)


### Documentation Updates

* fix mosquitto priorityclass ([472c8e6](https://github.com/marinatedconcrete/config/commit/472c8e6be3c1ca2cf9fc965ef87a60feee29cd57))

## [2.0.0](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto@v1.0.0...kustomize-mosquitto@v2.0.0) (2025-03-21)


### ⚠ BREAKING CHANGES

* require `priorityclass` component, and add appropriate `priorityClass` ([#285](https://github.com/marinatedconcrete/config/issues/285))

### Features

* require `priorityclass` component, and add appropriate `priorityClass` ([#285](https://github.com/marinatedconcrete/config/issues/285)) ([a148a93](https://github.com/marinatedconcrete/config/commit/a148a93e5638ad7b0822a1c23f58154e8642f5f5))


### Documentation Updates

* Add and Standardize Badging ([#278](https://github.com/marinatedconcrete/config/issues/278)) ([9f21755](https://github.com/marinatedconcrete/config/commit/9f21755bdeaa287887215ca76586aa070d17656e))


### Other Changes

* **package:** update eclipse-mosquitto docker tag to v2.0.21 ([0b91c16](https://github.com/marinatedconcrete/config/commit/0b91c1658c43c011081bb91e70d11cfa924bb50e))

## [1.0.0](https://github.com/marinatedconcrete/config/compare/kustomize-mosquitto-v0.1.0...kustomize-mosquitto@v1.0.0) (2025-02-15)


### Documentation Updates

* Update docs to show how to use as resource/component ([57b5c40](https://github.com/marinatedconcrete/config/commit/57b5c40e1b84aeeba94da488bf8203486a9fcf1f))


### Other Changes

* **deps:** pin and auto-update mosquitto images ([cb7dfe4](https://github.com/marinatedconcrete/config/commit/cb7dfe4d4d94011f4f86f53882defa8640b1c372))
