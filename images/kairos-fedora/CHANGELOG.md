# Changelog

## [1.4.2](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.4.1...kairos-fedora-1.4.2) (2026-12-26)


### Documentation Updates

* **kairos-fedora:** document how to build a custom image ([#1565](https://github.com/marinatedconcrete/config/issues/1565)) ([6274972](https://github.com/marinatedconcrete/config/commit/6274972ecc1b7f5259a0d50e1d6f1776951492f4))

## [1.4.1](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.4.0...kairos-fedora-1.4.1) (2026-12-19)


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.37.4+k3s1 ([#1525](https://github.com/marinatedconcrete/config/issues/1525)) ([d5e0235](https://github.com/marinatedconcrete/config/commit/d5e0235d3fd5ebff753281b7a8d9327b9200f5b1))

## [1.4.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.3.0...kairos-fedora-1.4.0) (2026-12-17)


### Features

* **verify-image:** add an action that verifies the signature of a published image ([#1386](https://github.com/marinatedconcrete/config/issues/1386)) ([c26a2be](https://github.com/marinatedconcrete/config/commit/c26a2be7c42ada7f013eccd46a919b04671d646e))


### Documentation Updates

* **kairos-fedora:** name the timeout syntax in the image README ([#1435](https://github.com/marinatedconcrete/config/issues/1435)) ([e4e8e5c](https://github.com/marinatedconcrete/config/commit/e4e8e5c0fd1bac0327272757fc42df567cc7df28))


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.37.3+k3s1 ([4cc9ece](https://github.com/marinatedconcrete/config/commit/4cc9ecef3518b408342c1a57cd9a473c3c53ed51))
* **package:** update quay.io/kairos/kairos-init docker tag to v4.9.3 ([#1446](https://github.com/marinatedconcrete/config/issues/1446)) ([5051bfa](https://github.com/marinatedconcrete/config/commit/5051bfa44c382d218617423626172bfdb6c5f1bb))

## [1.3.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.2.0...kairos-fedora-1.3.0) (2026-12-11)


### Features

* **package:** update quay.io/kairos/kairos-init docker tag to v4.9.0 ([#1319](https://github.com/marinatedconcrete/config/issues/1319)) ([400a119](https://github.com/marinatedconcrete/config/commit/400a11900ade4d3394b546fe3d3848bcfaed8a16))


### Documentation Updates

* document how to verify the image signatures ([#1379](https://github.com/marinatedconcrete/config/issues/1379)) ([e84a173](https://github.com/marinatedconcrete/config/commit/e84a1735ffe615a90df1cb4df0d9672108aa4ab0))


### Other Changes

* **package:** update quay.io/kairos/kairos-init docker tag to v4.9.1 ([#1335](https://github.com/marinatedconcrete/config/issues/1335)) ([ea483d2](https://github.com/marinatedconcrete/config/commit/ea483d2dd4d041cffa939c1c370b78f70294b5a8))

## [1.2.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.1.1...kairos-fedora-1.2.0) (2026-12-01)


### Features

* **package:** update quay.io/kairos/kairos-init docker tag to v4.7.0 ([#1059](https://github.com/marinatedconcrete/config/issues/1059)) ([a530c94](https://github.com/marinatedconcrete/config/commit/a530c94062bf6f783a279682cbf604a78a07adaa))
* **package:** update quay.io/kairos/kairos-init docker tag to v4.8.0 ([#1237](https://github.com/marinatedconcrete/config/issues/1237)) ([5b9869e](https://github.com/marinatedconcrete/config/commit/5b9869ea257d294d6e2645702613f1fadc3966ea))


### Bug Fixes

* **kairos-fedora:** correct the workflow path filter and image labels ([#1119](https://github.com/marinatedconcrete/config/issues/1119)) ([38bd300](https://github.com/marinatedconcrete/config/commit/38bd300e063291fbf51fe2e05f97bfacd7e8d0bd))

## [1.1.1](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.1.0...kairos-fedora-1.1.1) (2026-11-17)


### Other Changes

* **package:** update quay.io/kairos/kairos-init docker tag to v4.5.2 ([#1048](https://github.com/marinatedconcrete/config/issues/1048)) ([0e4e8aa](https://github.com/marinatedconcrete/config/commit/0e4e8aaeb74b854a2553e096c80344e98c448c41))

## [1.1.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.0.1...kairos-fedora-1.1.0) (2026-11-14)


### Features

* **package:** update quay.io/kairos/kairos-init docker tag to v4.5.0 ([#1034](https://github.com/marinatedconcrete/config/issues/1034)) ([a481e48](https://github.com/marinatedconcrete/config/commit/a481e48bcbed775ee36b326fb651ac52c194e581))


### Documentation Updates

* **kairos-fedora:** describe the cloud datasource probe ([#1044](https://github.com/marinatedconcrete/config/issues/1044)) ([642056f](https://github.com/marinatedconcrete/config/commit/642056f464dbf7f799f431c09837b475247c8312))

## [1.0.1](https://github.com/marinatedconcrete/config/compare/kairos-fedora-1.0.0...kairos-fedora-1.0.1) (2026-11-07)


### Bug Fixes

* **kairos-fedora:** read the Kairos Agent version from kairos-agent 4 ([f55b89f](https://github.com/marinatedconcrete/config/commit/f55b89f057de8e34e9c27da961003af528c1bc4a))
* **kairos-fedora:** unload the GRUB tpm module for an old grub.cfg ([#1000](https://github.com/marinatedconcrete/config/issues/1000)) ([5256abb](https://github.com/marinatedconcrete/config/commit/5256abb6bdff289f887eca4e973c7515a5045ac3))

## [1.0.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.11.0...kairos-fedora-1.0.0) (2026-11-06)


### ⚠ BREAKING CHANGES

* **package:** Kairos v4.4.0 stops the boot when a persistent state mount fails. It does not persist `/usr/libexec`. It enables CIS Level 1 hardening by default and mounts `/tmp` `noexec`. It changes the `sshd` values in `/etc/ssh/sshd_config.d/05-kairos-hardening.conf`. `PermitRootLogin` changes from `no` to `prohibit-password`. To override a value, add a drop-in that sorts before `05-`.
* **deps:** upgrade to fedora 45

### Features

* add reusable image release notes action ([#893](https://github.com/marinatedconcrete/config/issues/893)) ([47de9f2](https://github.com/marinatedconcrete/config/commit/47de9f213b055950c4174189279c9ccb102fbc70))
* **deps:** upgrade to fedora 45 ([242d244](https://github.com/marinatedconcrete/config/commit/242d244ff132dc689c960b78c7530de8d1fb106a))
* **package:** update kairos-init to v4.4.0 ([#927](https://github.com/marinatedconcrete/config/issues/927)) ([58814a3](https://github.com/marinatedconcrete/config/commit/58814a381e9584aaf7769d67237a2d59409404d3))


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.37.2+k3s1 ([#994](https://github.com/marinatedconcrete/config/issues/994)) ([7f0ea4f](https://github.com/marinatedconcrete/config/commit/7f0ea4fe85612f387f82cce8bee13fc527c457f7))
* **package:** update quay.io/kairos/auroraboot docker tag to v0.29.0 ([#965](https://github.com/marinatedconcrete/config/issues/965)) ([026c238](https://github.com/marinatedconcrete/config/commit/026c2385ea7ac14ef8823c2dfc1b8dd0705843e6))

## [0.11.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.10.1...kairos-fedora-0.11.0) (2026-10-25)


### Features

* **package:** Update dependency k3s-io/k3s to v1.37.1+k3s1 ([#939](https://github.com/marinatedconcrete/config/issues/939)) ([7eb733e](https://github.com/marinatedconcrete/config/commit/7eb733e283d6d2eccb8209de659338245485932f))

## [0.10.1](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.10.0...kairos-fedora-0.10.1) (2026-10-20)


### Other Changes

* **package:** update AuroraBoot to v0.28.0 ([#920](https://github.com/marinatedconcrete/config/issues/920)) ([8823678](https://github.com/marinatedconcrete/config/commit/8823678e7f2ef9d709ba9dacd42f8757ad4cb3e4))

## [0.10.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.9.0...kairos-fedora-0.10.0) (2026-10-08)


### Features

* include the hostname command ([9dd85eb](https://github.com/marinatedconcrete/config/commit/9dd85eb319fe725b5c56a173f9feca49a8844de7))


### Bug Fixes

* **package:** revert kairos-fedora to Fedora 44 ([33809b8](https://github.com/marinatedconcrete/config/commit/33809b8ccfda50d94957c8db33eb7ef534d9bb10))
* **renovate:** track the pinned tool images in shell scripts ([09f7b4d](https://github.com/marinatedconcrete/config/commit/09f7b4d05dc22ecf7cd2a96206ec4a5abbf54e41))


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.36.4+k3s1 ([37741ba](https://github.com/marinatedconcrete/config/commit/37741bab415bb4357144ed262ca39031a0489129))
* **package:** update fedora docker tag to v45 ([#695](https://github.com/marinatedconcrete/config/issues/695)) ([dfcc54d](https://github.com/marinatedconcrete/config/commit/dfcc54dfe8a1aa5fec2aa12882577f47b8f76515))
* **package:** update quay.io/kairos/kairos-init docker tag to v0.17.3 ([#855](https://github.com/marinatedconcrete/config/issues/855)) ([3f627bd](https://github.com/marinatedconcrete/config/commit/3f627bd85e582f87607c575fa3424f37d7039046))

## [0.9.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.8.1...kairos-fedora-0.9.0) (2026-07-16)


### Features

* include tcpdump ([#814](https://github.com/marinatedconcrete/config/issues/814)) ([e0da7bb](https://github.com/marinatedconcrete/config/commit/e0da7bbd548c1be5a244289f9f1147efa8d2ff15))


### Bug Fixes

* use sshd service for kairos fedora ([#797](https://github.com/marinatedconcrete/config/issues/797)) ([a1f5522](https://github.com/marinatedconcrete/config/commit/a1f5522bd31160a20ac765238b2cbf9cc9b7d581))


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.36.2+k3s1 ([1eef8e0](https://github.com/marinatedconcrete/config/commit/1eef8e0058a1e9e73ee14382d90577d6201e3e7e))
* **package:** update quay.io/kairos/kairos-init docker tag to v0.14.0 ([#756](https://github.com/marinatedconcrete/config/issues/756)) ([767c560](https://github.com/marinatedconcrete/config/commit/767c560a37e68e4d3ff97adef424b9edf14aff76))
* **package:** update quay.io/kairos/kairos-init docker tag to v0.15.2 ([#804](https://github.com/marinatedconcrete/config/issues/804)) ([b088bb6](https://github.com/marinatedconcrete/config/commit/b088bb6dbe61d6d72b565425ee86e4518d0ad48b))
* **package:** update quay.io/kairos/kairos-init docker tag to v0.16.1 ([#812](https://github.com/marinatedconcrete/config/issues/812)) ([0812717](https://github.com/marinatedconcrete/config/commit/0812717640129e7d81a6f9954cd59350e1c0592e))

## [0.8.1](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.8.0...kairos-fedora-0.8.1) (2026-05-30)


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.36.1+k3s1 ([8443f1f](https://github.com/marinatedconcrete/config/commit/8443f1fb581dff9d4031c95d5a4841f48b04a9c9))

## [0.8.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.7.1...kairos-fedora-0.8.0) (2026-05-25)


### Features

* **package:** Update dependency k3s-io/k3s to v1.36.0+k3s1 ([#733](https://github.com/marinatedconcrete/config/issues/733)) ([e950853](https://github.com/marinatedconcrete/config/commit/e950853fe140187e672af893752af471ed5cde60))


### Other Changes

* **package:** update quay.io/kairos/kairos-init docker tag to v0.13.1 ([#728](https://github.com/marinatedconcrete/config/issues/728)) ([51cd01c](https://github.com/marinatedconcrete/config/commit/51cd01c23355721784785c66463e40973b8f37b6))

## [0.7.1](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.7.0...kairos-fedora-0.7.1) (2026-05-16)


### Other Changes

* **package:** update quay.io/kairos/kairos-init docker tag to v0.12.1 ([#706](https://github.com/marinatedconcrete/config/issues/706)) ([96c0262](https://github.com/marinatedconcrete/config/commit/96c0262e2335516ca0849b347d89b8676ca21a76))
* **package:** update quay.io/kairos/kairos-init docker tag to v0.13.0 ([#722](https://github.com/marinatedconcrete/config/issues/722)) ([63dc996](https://github.com/marinatedconcrete/config/commit/63dc996214765d9aa5a6a312c2d77186c228676d))

## [0.7.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.6.0...kairos-fedora-0.7.0) (2026-05-11)


### Features

* add more firmware to the fedora builds ([#713](https://github.com/marinatedconcrete/config/issues/713)) ([1c1567f](https://github.com/marinatedconcrete/config/commit/1c1567f4b0e3b5ee6f552cd47572eea88398efff))

## [0.6.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.5.0...kairos-fedora-0.6.0) (2026-05-11)


### Features

* add firmware to the fedora builds ([#711](https://github.com/marinatedconcrete/config/issues/711)) ([c91f5c3](https://github.com/marinatedconcrete/config/commit/c91f5c32c2451593c7fe7cc902440c52775eb2ad))

## [0.5.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.4.0...kairos-fedora-0.5.0) (2026-05-08)


### Features

* **kairos-fedora:** disable firewalld ([#709](https://github.com/marinatedconcrete/config/issues/709)) ([55798aa](https://github.com/marinatedconcrete/config/commit/55798aab571a4010e3dee3a1c4943b935fd326e3))


### Bug Fixes

* **deps:** fedora cannot be pinned ([#708](https://github.com/marinatedconcrete/config/issues/708)) ([7f111d5](https://github.com/marinatedconcrete/config/commit/7f111d587f82b5b81d386e4d322b257170c01f4d))


### Other Changes

* **package:** update dependency k3s-io/k3s to v1.35.4+k3s1 ([#691](https://github.com/marinatedconcrete/config/issues/691)) ([dbca4a4](https://github.com/marinatedconcrete/config/commit/dbca4a40b67134dcf2d184fab1a8789313a1b100))

## [0.4.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.3.0...kairos-fedora-0.4.0) (2026-05-02)


### Features

* Enable iSCSI for kairos-fedora ([#701](https://github.com/marinatedconcrete/config/issues/701)) ([67004ca](https://github.com/marinatedconcrete/config/commit/67004ca273165840f83b637fab4adb901b5bde57))
* enable k3s firewall rules for kairos-fedora ([#702](https://github.com/marinatedconcrete/config/issues/702)) ([29a0ff7](https://github.com/marinatedconcrete/config/commit/29a0ff7a6e433618beb17c14c72b6d4148e7e14b))

## [0.3.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.2.0...kairos-fedora-0.3.0) (2026-05-02)


### Features

* add some packages, systemd-networkd, and enable sshd ([#699](https://github.com/marinatedconcrete/config/issues/699)) ([e362ef9](https://github.com/marinatedconcrete/config/commit/e362ef99a22443775d5ce96390e9e00f4b5840f2))

## [0.2.0](https://github.com/marinatedconcrete/config/compare/kairos-fedora-0.1.0...kairos-fedora-0.2.0) (2026-05-01)


### Features

* Add a kairos-fedora image ([#694](https://github.com/marinatedconcrete/config/issues/694)) ([8a2fa2c](https://github.com/marinatedconcrete/config/commit/8a2fa2c980cb64ce70567ee14e5e653368975cef))
