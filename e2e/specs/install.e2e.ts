import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { $, browser, expect } from "@wdio/globals";
import {
	confirm, dialog, footer, gameList, hero, install, installFolder, LIBRARY, listedGames, main, NATIVE, openGame, restart,
	runs, section, signIn, SYSTEM, toast, toastGone, windowTitle,
} from "../app.ts";

const versions = () => $("section[aria-labelledby='h-ver']");
/** Whether the game made for this system is running. */
const gameRuns = () => runs(NATIVE.process);
const installed = (version: string) =>
	expect(main()).toHaveText(`Installed · ${version}`, { containing: true, ignoreCase: true, wait: 30_000 });

describe("Installing, playing and uninstalling a game", () => {
	before(signIn);

	it(`downloads ${NATIVE.title} and says when it is ready`, async () => {
		await openGame(NATIVE.title);
		await hero("Install").click();
		await expect(dialog()).toHaveText(expect.stringContaining(LIBRARY));
		await confirm("Install");
		await expect(toast()).toHaveText(expect.stringContaining(NATIVE.title));
		await hero("Play").waitForExist({ timeout: 30_000 });
		await expect(footer()).toHaveText(expect.stringContaining("No downloads"));
	});

	it("puts the game into the library folder, with a note of what it is", () => {
		const folder = installFolder(NATIVE.title, readdirSync(LIBRARY));
		expect(existsSync(join(folder, "files", NATIVE.program))).toBe(true);
		const manifest = JSON.parse(readFileSync(join(folder, ".stault", "manifest.json"), "utf8"));
		expect(manifest.title).toBe(NATIVE.title);
		expect(manifest.type).toBe(NATIVE.type);
		// The download's own files are gone once the game is installed.
		expect(existsSync(join(folder, ".stault", "download"))).toBe(false);
	});

	it("shows the install on the game's page", async () => {
		await installed(NATIVE.version);
		await expect(main()).toHaveText(expect.stringContaining(installFolder(NATIVE.title, readdirSync(LIBRARY))));
		await expect(versions()).toHaveText(expect.stringContaining("INSTALLED"));
		await expect(main().$("button=Uninstall…")).toExist();
	});

	it("shows it everywhere else too", async () => {
		await gameList().$("button*=Installed · 1").click();
		expect(await listedGames()).toEqual([NATIVE.title]);
		await gameList().$("button*=All ·").click();

		await section("Downloads").click();
		await expect($("section[aria-labelledby='h-done']")).toHaveText(expect.stringContaining(NATIVE.title));

		await section("Library").click();
		await expect($("section[aria-labelledby='h-cont']")).toHaveText(NATIVE.title, { containing: true, ignoreCase: true });
	});

	it("starts the game", async () => {
		await openGame(NATIVE.title);
		await hero("Play").click();
		await expect(hero("Stop")).toHaveText(expect.stringContaining("Playing · 0 min"));
		await browser.waitUntil(gameRuns);
		await expect(main()).toHaveText(expect.stringMatching(/PROGRESS\s*Playing/));
		await expect(gameList().$(`button*=${NATIVE.title}`)).toHaveText(expect.stringContaining("Playing now"));
		// A running game can't be uninstalled.
		await expect(main().$("button=Uninstall…")).not.toExist();
	});

	it("stops the game", async () => {
		await hero("Stop").click();
		await hero("Play").waitForExist();
		await browser.waitUntil(() => !gameRuns());
	});

	it("asks before uninstalling, and keeps the game on Cancel", async () => {
		await main().$("button=Uninstall…").click();
		await expect(dialog().$("h2")).toHaveText(`Uninstall ${NATIVE.title}?`, { ignoreCase: true });
		await dialog().$("button=Cancel").click();
		await expect(dialog()).not.toExist();
		await expect(hero("Play")).toExist();
	});

	it("uninstalls from the game's menu and deletes its files", async () => {
		await gameList().$(`button*=${NATIVE.title}`).click({ button: "right" });
		await $("[role=menu]").$("button*=Uninstall").click();
		await dialog().$("button=Uninstall").click();
		await expect(toast()).toHaveText(expect.stringContaining(`${NATIVE.title} uninstalled`));
		await hero("Install").waitForExist();
		expect(readdirSync(LIBRARY).filter((entry) => entry.startsWith(NATIVE.title))).toEqual([]);
	});

	it("installs the version that was asked for", async () => {
		await openGame("Pixel Drift");
		await toastGone();
		await versions().$$("button=Install")[1].click();
		await confirm("Install");
		await installed("v1.1.0");
	});

	it("switches to another version", async () => {
		await toastGone();
		await versions().$("button=Switch").click();
		await expect(dialog()).toHaveText(expect.stringContaining("SWITCH VERSION"));
		await confirm("Switch version");
		await installed("v1.2.0");
	});

	it("keeps its installs when the app starts again", async () => {
		await install(NATIVE.title);
		await restart();
		await gameList().$("button*=Installed · 2").waitForExist();
	});

	if (SYSTEM === "Windows") {
		it("starts a game through its script", async () => {
			await install("Salt & Sail");
			await hero("Play").click();
			await browser.waitUntil(() => runs("Sail.exe"));
			// The script's console is hidden. The game's own window must not be.
			await browser.waitUntil(() => windowTitle("Sail") === "Stault Sample");
			const files = join(installFolder("Salt & Sail", readdirSync(LIBRARY)), "files");
			expect(readFileSync(join(files, "Engine", "save.txt"), "utf8")).toContain("--from-script");
		});

		it("stops it along with the script", async () => {
			await hero("Stop").click();
			await hero("Play").waitForExist();
			await browser.waitUntil(() => !runs("Sail.exe"));
		});
	}
});
