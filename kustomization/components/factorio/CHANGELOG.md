# Changelog

## [1.1.0](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v1.0.1...kustomize-factorio@v1.1.0) (2027-01-02)


### Features

* **package:** update ofsm/ofsm docker tag to v0.11.0 ([058787e](https://github.com/marinatedconcrete/config/commit/058787ee5ca85b1a07f7c66f1fdadb64b8395010))


### Other Changes

* **package:** update ofsm/ofsm docker tag to v0.11.1 ([56e4509](https://github.com/marinatedconcrete/config/commit/56e4509d5b9e97b9b70b79c8c36cc7dd2b2a868a))

## [1.0.1](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v1.0.0...kustomize-factorio@v1.0.1) (2026-12-23)


### Documentation Updates

* link the kustomize-&lt;name&gt;.yml release asset in the component READMEs ([#1190](https://github.com/marinatedconcrete/config/issues/1190)) ([bd58444](https://github.com/marinatedconcrete/config/commit/bd5844482558293e135097a8ae33cb479008cb02))
* name the required components in the component READMEs ([5a218e7](https://github.com/marinatedconcrete/config/commit/5a218e767cf988263f2d49ca1754606120faf69e))

## [1.0.0](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v0.1.5...kustomize-factorio@v1.0.0) (2026-11-10)


### ⚠ BREAKING CHANGES

* **factorio:** the pod runs in a user namespace.  Each node must support user namespaces, or the pod does not start.  A consumer that sets `hostUsers: false` in a patch can remove that patch.

### Features

* **factorio:** meet the restricted pod security standard ([#1027](https://github.com/marinatedconcrete/config/issues/1027)) ([ac44fe3](https://github.com/marinatedconcrete/config/commit/ac44fe39ee1319d68de18534af8a6b74c0666231))

## [0.1.5](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v0.1.4...kustomize-factorio@v0.1.5) (2026-10-17)


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))

## [0.1.4](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v0.1.3...kustomize-factorio@v0.1.4) (2026-07-21)


### Bug Fixes

* **factorio:** fsGroup should be the nogroup group (65534) ([#820](https://github.com/marinatedconcrete/config/issues/820)) ([3b74b31](https://github.com/marinatedconcrete/config/commit/3b74b3188ed3a6d07017a69903387551f1b3e448))

## [0.1.3](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v0.1.2...kustomize-factorio@v0.1.3) (2025-04-22)


### Bug Fixes

* handle syntax change for volume claim templates ([#338](https://github.com/marinatedconcrete/config/issues/338)) ([e5c9899](https://github.com/marinatedconcrete/config/commit/e5c9899e2ea20911fea8387091dc7fb38ef72e9c))

## [0.1.2](https://github.com/marinatedconcrete/config/compare/kustomize-factorio@v0.1.1...kustomize-factorio@v0.1.2) (2025-03-01)


### Documentation Updates

* Add and Standardize Badging ([#278](https://github.com/marinatedconcrete/config/issues/278)) ([9f21755](https://github.com/marinatedconcrete/config/commit/9f21755bdeaa287887215ca76586aa070d17656e))

## [0.1.1](https://github.com/marinatedconcrete/config/compare/kustomize-factorio-v0.1.0...kustomize-factorio@v0.1.1) (2025-02-13)


### Documentation Updates

* document how to use this component ([0dd76f3](https://github.com/marinatedconcrete/config/commit/0dd76f3718e183cf3b0784ba7f011d0d72d31265))


### Other Changes

* **deps:** pin ofsm version ([f841d13](https://github.com/marinatedconcrete/config/commit/f841d13bf0d6c0ab5abc8ebb5801a1bc41e9f049))
