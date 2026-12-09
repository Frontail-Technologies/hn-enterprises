const fs = require("fs");
const path = require("path");

exports.default = async function afterPack(context) {
  const resourcesDir =
    context.electronPlatformName === "darwin"
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources")
      : path.join(context.appOutDir, "resources");

  const standaloneSrc = path.join(__dirname, "..", ".next", "standalone");
  const standaloneDest = path.join(resourcesDir, "standalone");

  // Source maps and Next's build-trace files (*.nft.json) are never read when the app runs:
  // leaving them out means fewer files for the installer to write (and Defender to scan).
  const skip = (file) => file.endsWith(".map") || file.endsWith(".nft.json");
  fs.cpSync(standaloneSrc, standaloneDest, { recursive: true, dereference: true, filter: (src) => !skip(src) });
  console.log(`[after-pack] Copied .next/standalone -> ${standaloneDest} (without source maps and trace files)`);
};
