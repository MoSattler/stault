import type { ElectrobunConfig } from "electrobun";
import packageJson from "./package.json";

// 7-Zip extracts downloaded games. Only this platform's binary goes in the bundle.
const sevenZipDir = `node_modules/7zip-bin-full/${
	{ darwin: "mac", win32: "win", linux: "linux" }[process.platform as "darwin" | "win32" | "linux"]
}/${process.arch}`;
const sevenZipFiles = process.platform === "win32" ? ["7z.exe", "7z.dll"] : ["7zz"];

// Ludusavi finds and moves game saves; on Linux, umu-launcher runs Windows games.
// dev/fetch-vendor.ts puts them in vendor/.
const ludusaviFiles = [process.platform === "win32" ? "ludusavi.exe" : "ludusavi", "legal.zip"];

// A macOS release build is signed and notarized when a Developer ID is set up, as
// the release workflow does. Without one (a contributor's Mac, a fork's pull
// request) it stays unsigned. Dev builds are never signed.
const signMac = Boolean(process.env.ELECTROBUN_DEVELOPER_ID);

export default {
	app: {
		name: "Stault",
		identifier: "com.mosattler.stault",
		// release-please bumps the version in package.json when it prepares a release.
		version: packageJson.version,
	},
	build: {
		mainProcess: "bun",
		bun: {
			entrypoint: "src/bun/index.ts",
		},
		// Vite builds the webview into dist/; Hutch copies it into the bundle.
		copy: {
			"dist/index.html": "views/mainview/index.html",
			"dist/assets": "views/mainview/assets",
			...Object.fromEntries(
				[...sevenZipFiles, "License.txt"].map((file) => [`${sevenZipDir}/${file}`, `7zip/${file}`]),
			),
			...Object.fromEntries(
				ludusaviFiles.map((file) => [`vendor/ludusavi/${file}`, `ludusavi/${file}`]),
			),
			...(process.platform === "linux" ? { "vendor/umu/umu-run": "umu/umu-run" } : {}),
		},
		// Vite owns dist/, so it must not retrigger the watch loop.
		watchIgnore: ["dist/**"],
		// Use the system webview on every platform (no bundled Chromium).
		// The icons are rendered from assets/icon.svg by dev/make-icons.sh.
		mac: {
			bundleCEF: false,
			codesign: signMac,
			notarize: signMac,
			icons: "assets/icon.iconset",
		},
		linux: {
			bundleCEF: false,
			icon: "assets/icon.png",
		},
		win: {
			bundleCEF: false,
			icon: "assets/icon.ico",
		},
	},
} satisfies ElectrobunConfig;
