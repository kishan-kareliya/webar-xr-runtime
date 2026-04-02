# 8th Wall Engine Binary

Place the 8th Wall distributed engine binary files in this directory.

## How to get the files

1. Go to https://github.com/8thwall/engine
2. Download the latest release (zip or tarball)
3. Extract and copy the following into this `/public/xr/` directory:
   - `xr.js`  ← the main engine script
   - `chunks/` folder  ← WASM chunks (including `slam` for world tracking)
   - Any `.wasm` files that come with the release

## After placing files

Your `/public/xr/` directory should look like:
```
public/
  xr/
    README.md        ← this file
    xr.js            ← engine binary
    chunks/
      slam.js        ← SLAM / world tracking
      ...
```

## License

The engine binary is **free to use** (including commercially) under the
[8th Wall distribution license](https://www.8thwall.com/docs/migration/faq/#distributed-engine-binary-license-and-permitted-use).
It is **not open source** and cannot be modified or redistributed in altered form.
