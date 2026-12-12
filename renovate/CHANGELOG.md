# Changelog

## [2.11.1](https://github.com/marinatedconcrete/config/compare/renovate-config-2.11.0...renovate-config-2.11.1) (2026-12-12)


### Bug Fixes

* **renovate:** select versions of the actions in this repository ([#1392](https://github.com/marinatedconcrete/config/issues/1392)) ([725c313](https://github.com/marinatedconcrete/config/commit/725c313e3f2bf4c5309809df66b5cc6739096e4f))

## [2.11.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.10.0...renovate-config-2.11.0) (2026-12-02)


### Features

* **e2fsprogs:** add an image that formats ext4 file systems ([#1230](https://github.com/marinatedconcrete/config/issues/1230)) ([07d538f](https://github.com/marinatedconcrete/config/commit/07d538f73b385563bccab4dfe49cb2351ce3c931))

## [2.10.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.9.0...renovate-config-2.10.0) (2026-11-29)


### Features

* **docker-hub-proxy:** add a Docker Hub pull-through cache ([#1212](https://github.com/marinatedconcrete/config/issues/1212)) ([ddee9f9](https://github.com/marinatedconcrete/config/commit/ddee9f922d5c5106ff67f1199994c33f4ef4f651))
* **forgejo-runner:** add the Forgejo runner components ([#1210](https://github.com/marinatedconcrete/config/issues/1210)) ([2b3829b](https://github.com/marinatedconcrete/config/commit/2b3829bbc46ca722240a5a13911e927c43cd6418))
* **renovate:** pin GitHub Actions to full versions ([#1148](https://github.com/marinatedconcrete/config/issues/1148)) ([3f5bb1e](https://github.com/marinatedconcrete/config/commit/3f5bb1e5259f34a54d9dd610757c94d45e1dbc43))


### Bug Fixes

* **renovate:** group Pod Security component releases in the shared preset ([0763525](https://github.com/marinatedconcrete/config/commit/076352595318a9b0178b74610cc43f0e7a7b84ea))

## [2.9.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.8.0...renovate-config-2.9.0) (2026-11-08)


### Features

* **kube-vip-wireguard:** add a component that serves Services over WireGuard ([#1010](https://github.com/marinatedconcrete/config/issues/1010)) ([de1dc7d](https://github.com/marinatedconcrete/config/commit/de1dc7d867855cc889044e1d001ecfa4e3f4029b))

## [2.8.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.7.0...renovate-config-2.8.0) (2026-11-08)


### Features

* release devcontainer-base with CalVer versions ([#1004](https://github.com/marinatedconcrete/config/issues/1004)) ([ec99ec3](https://github.com/marinatedconcrete/config/commit/ec99ec3b0fd71252d374dbf86f211626eeb899b5))

## [2.7.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.6.1...renovate-config-2.7.0) (2026-11-06)


### Features

* add reusable image release notes action ([#893](https://github.com/marinatedconcrete/config/issues/893)) ([47de9f2](https://github.com/marinatedconcrete/config/commit/47de9f213b055950c4174189279c9ccb102fbc70))

## [2.6.1](https://github.com/marinatedconcrete/config/compare/renovate-config-2.6.0...renovate-config-2.6.1) (2026-09-26)


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))

## [2.6.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.5.0...renovate-config-2.6.0) (2026-08-29)


### Features

* **buildah-action-runner:** create a buildah image to use in runners ([#842](https://github.com/marinatedconcrete/config/issues/842)) ([0912a80](https://github.com/marinatedconcrete/config/commit/0912a8021e20b2cce46dfd0f4881659fc5a1fad9))

## [2.5.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.4.2...renovate-config-2.5.0) (2026-07-03)


### Features

* Introduce the github ci runner image ([#778](https://github.com/marinatedconcrete/config/issues/778)) ([8b9456a](https://github.com/marinatedconcrete/config/commit/8b9456af937d1ed001104d9fc8896f179524edfb))

## [2.4.2](https://github.com/marinatedconcrete/config/compare/renovate-config-2.4.1...renovate-config-2.4.2) (2026-06-01)


### Bug Fixes

* **renovate:** overriding the dep name breaks branch creation ([#754](https://github.com/marinatedconcrete/config/issues/754)) ([9170988](https://github.com/marinatedconcrete/config/commit/9170988a549dc806f03842f6cd8ddce5a55269b4))

## [2.4.1](https://github.com/marinatedconcrete/config/compare/renovate-config-2.4.0...renovate-config-2.4.1) (2026-05-31)


### Bug Fixes

* allow renovate to resolve the ansible-galaxy package ([#753](https://github.com/marinatedconcrete/config/issues/753)) ([5a56ffd](https://github.com/marinatedconcrete/config/commit/5a56ffdaf612c826a51b0a9f4cb139af60d49170))
* **renovate:** map kairos-fedora image changelog ([#751](https://github.com/marinatedconcrete/config/issues/751)) ([1945f47](https://github.com/marinatedconcrete/config/commit/1945f47e8b80b013b21e415bffdeccc0562ef038))


### Other Changes

* remove kairos-ubuntu image ([#750](https://github.com/marinatedconcrete/config/issues/750)) ([656e85c](https://github.com/marinatedconcrete/config/commit/656e85ce605da90ddfdfe08a831a287c7bd95d3b))

## [2.4.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.3.0...renovate-config-2.4.0) (2026-05-14)


### Features

* Add a kairos-fedora image ([#694](https://github.com/marinatedconcrete/config/issues/694)) ([8a2fa2c](https://github.com/marinatedconcrete/config/commit/8a2fa2c980cb64ce70567ee14e5e653368975cef))

## [2.3.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.2.0...renovate-config-2.3.0) (2025-12-26)


### Features

* let renovate properly manage the Microsoft devcontainer image ([#590](https://github.com/marinatedconcrete/config/issues/590)) ([fa9867f](https://github.com/marinatedconcrete/config/commit/fa9867f2d6505037238ecc055a8112e06a0ac8d7))

## [2.2.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.1.1...renovate-config-2.2.0) (2025-08-31)


### Features

* Ensure each thing we release is not grouped by renovate ([#481](https://github.com/marinatedconcrete/config/issues/481)) ([94d23b4](https://github.com/marinatedconcrete/config/commit/94d23b42473be3f4ed30449a98ab54199d8ae585))

## [2.1.1](https://github.com/marinatedconcrete/config/compare/renovate-config-2.1.0...renovate-config-2.1.1) (2025-05-28)


### Other Changes

* **config:** Migrate renovate configs to the new syntax ([#399](https://github.com/marinatedconcrete/config/issues/399)) ([163e2d6](https://github.com/marinatedconcrete/config/commit/163e2d68a1eeb1ac1b6f945ae373bf7cdfe4da80))

## [2.1.0](https://github.com/marinatedconcrete/config/compare/renovate-config-2.0.1...renovate-config-2.1.0) (2025-04-18)


### Features

* Create a recommended renovate settings to share ([#326](https://github.com/marinatedconcrete/config/issues/326)) ([e946095](https://github.com/marinatedconcrete/config/commit/e946095f53caab8fbb4c4148dfd35cc9d0fd809d))

## [2.0.1](https://github.com/marinatedconcrete/config/compare/renovate-config-2.0.0...renovate-config-2.0.1) (2025-04-18)


### Bug Fixes

* remove renovate deb matching ([#317](https://github.com/marinatedconcrete/config/issues/317)) ([15c5ba7](https://github.com/marinatedconcrete/config/commit/15c5ba76c34fd257d1f1ea404e0060bea3f43d6b))

## [2.0.0](https://github.com/marinatedconcrete/config/compare/renovate-config-1.1.1...renovate-config-2.0.0) (2025-02-15)


### ⚠ BREAKING CHANGES

* do not extend any existing config or set a timezone
* rename `default.json` to `marinatedconcrete.json` to support more configs

### Features

* add a new devcontainer shared config ([08dc5bd](https://github.com/marinatedconcrete/config/commit/08dc5bd3a13b11d1d3beda936df406e1b1fc0724))
* add support for devcontainer versioned-debs ([5b91bf7](https://github.com/marinatedconcrete/config/commit/5b91bf79a9b88c77127d685307a3b859e94f464d))
* rename `default.json` to `marinatedconcrete.json` to support more configs ([4f7eabb](https://github.com/marinatedconcrete/config/commit/4f7eabb0d1bcde2ac54c901809510c6d197c5cd7))


### Bug Fixes

* do not extend any existing config or set a timezone ([b787e5b](https://github.com/marinatedconcrete/config/commit/b787e5b3cee3c1f3d1f9f3c7e97acf24f3a5bade))

## [1.1.1](https://github.com/marinatedconcrete/config/compare/renovate-config-1.1.0...renovate-config-1.1.1) (2025-02-15)


### Bug Fixes

* be more flexible on where to find `kustomization.yml` files ([2abbd3d](https://github.com/marinatedconcrete/config/commit/2abbd3d744dd71e9de433c61b59a441813c834c4))
* run `just format` ([5a0e7d1](https://github.com/marinatedconcrete/config/commit/5a0e7d1372928716cb04c60bd4201122a7027ab0))

## [1.1.0](https://github.com/marinatedconcrete/config/compare/renovate-config-1.0.1...renovate-config-1.1.0) (2025-02-12)


### Features

* Detect versioning of this library in a Renovate config ([0ac244a](https://github.com/marinatedconcrete/config/commit/0ac244adb24d1cbde68f27fe9bea584f805c5ccc))


### Documentation Updates

* reference a version that will actually update itself ([bd2ec3c](https://github.com/marinatedconcrete/config/commit/bd2ec3cf206bdd438a6bbd0339f0811e3c2855f9))


### Other Changes

* run prettier on `default.json` ([94cb7d0](https://github.com/marinatedconcrete/config/commit/94cb7d0cc988322d036e38239c4c64ea8e75647d))

## [1.0.1](https://github.com/marinatedconcrete/config/compare/renovate-config@v1.0.0...renovate-config-1.0.1) (2025-02-12)


### Bug Fixes

* use a tag that is hopefully more friendly for renovate ([436ec50](https://github.com/marinatedconcrete/config/commit/436ec50e2170e995dd7a6a141780f5ff2706fa72))

## 1.0.0 (2025-02-12)


### Features

* Create a new shareable Renovate config ([#254](https://github.com/marinatedconcrete/config/issues/254)) ([c2af8bf](https://github.com/marinatedconcrete/config/commit/c2af8bf12f414ec008849126ac124fd15c657ebf))


### Documentation Updates

* update syntax that actually works ([2fbc40c](https://github.com/marinatedconcrete/config/commit/2fbc40c56e352559491129b9f1d2b4ef8d45c57e))
