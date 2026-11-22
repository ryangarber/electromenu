import type { ElectromenuBarElement } from "../../src/webview/index.ts";

export type FixtureClick = { action?: string; data?: unknown };

/** Renders the fixture page; call the returned function with each click. */
export function mountFixtureView(menu: ElectromenuBarElement) {
	// biome-ignore lint/style/noNonNullAssertion: fixture
	const app = document.getElementById("app")!;
	const log: string[] = [];

	app.innerHTML = `
		<main>
			<h1>electromenu</h1>
			<p>Resolved menu mode: <code id="mode"></code></p>
			<textarea placeholder="Type here, then try Edit → Copy or Ctrl+N"></textarea>
			<h2>Clicks</h2>
			<ul id="log"></ul>
		</main>
	`;

	function render() {
		// biome-ignore lint/style/noNonNullAssertion: fixture
		document.getElementById("mode")!.textContent = menu.resolvedMode;
		// biome-ignore lint/style/noNonNullAssertion: fixture
		document.getElementById("log")!.innerHTML = log
			.map((entry) => `<li>${entry}</li>`)
			.join("");
	}

	menu.addEventListener("menumodechange", render);
	render();

	return ({ action, data }: FixtureClick) => {
		log.unshift(`${action}${data ? ` ${JSON.stringify(data)}` : ""}`);
		render();
	};
}
