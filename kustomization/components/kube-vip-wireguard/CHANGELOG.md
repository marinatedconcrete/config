# Changelog

## [1.0.2](https://github.com/marinatedconcrete/config/compare/kustomize-kube-vip-wireguard@v1.0.1...kustomize-kube-vip-wireguard@v1.0.2) (2027-01-01)


### Bug Fixes

* **kube-vip:** request 128Mi of memory in every DaemonSet ([#1654](https://github.com/marinatedconcrete/config/issues/1654)) ([2164f73](https://github.com/marinatedconcrete/config/commit/2164f7361b50ba123449ed40f010c3f6cec0ce00))
* **kube-vip:** set the generated version labels to v1.3.3 ([#1589](https://github.com/marinatedconcrete/config/issues/1589)) ([df3911a](https://github.com/marinatedconcrete/config/commit/df3911a4e4a1ca57bca644ff1454da01b29ea833))


### Documentation Updates

* name the required components in the component READMEs ([5a218e7](https://github.com/marinatedconcrete/config/commit/5a218e767cf988263f2d49ca1754606120faf69e))


### Other Changes

* **package:** update busybox:1.38.0 docker digest to 850f8d5 ([#1457](https://github.com/marinatedconcrete/config/issues/1457)) ([f9f2b90](https://github.com/marinatedconcrete/config/commit/f9f2b901d19da7f0cd93183743710a1767bb422e))
* **package:** update ghcr.io/kube-vip/kube-vip docker tag to v1.3.3 ([#1558](https://github.com/marinatedconcrete/config/issues/1558)) ([4bbd5ba](https://github.com/marinatedconcrete/config/commit/4bbd5ba8fac893e91273b0274e8a16f1d5bef5e1))

## [1.0.1](https://github.com/marinatedconcrete/config/compare/kustomize-kube-vip-wireguard@v1.0.0...kustomize-kube-vip-wireguard@v1.0.1) (2026-11-25)


### Other Changes

* **package:** update ghcr.io/kube-vip/kube-vip docker tag to v1.3.2 ([#1062](https://github.com/marinatedconcrete/config/issues/1062)) ([26350e5](https://github.com/marinatedconcrete/config/commit/26350e559a0c0eac844b5fa9f8fcbb562343c98c))
* **prettier:** format nested files with Prettier ([#1108](https://github.com/marinatedconcrete/config/issues/1108)) ([c6b6286](https://github.com/marinatedconcrete/config/commit/c6b6286db17cf2ab50a72158933351b8859fc4d9)), closes [#1086](https://github.com/marinatedconcrete/config/issues/1086)

## 1.0.0 (2026-11-08)


### Features

* **kube-vip-wireguard:** add a component that serves Services over WireGuard ([#1010](https://github.com/marinatedconcrete/config/issues/1010)) ([de1dc7d](https://github.com/marinatedconcrete/config/commit/de1dc7d867855cc889044e1d001ecfa4e3f4029b))
