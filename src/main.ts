import {
	Notice,
	Plugin,
	setIcon,
	TFile,
	TFolder,
} from "obsidian";

const ROOT_FOLDER = "Notater";
const LEGACY_ROOT_FOLDER = "notes";
const MASTER_INDEX = "Tidsnotater.md";
const WEEK_INDEX = "Ukentlig oversikt.md";
const DAY_INDEX = "Daglige notater.md";

interface NoteEntry {
	file: TFile;
	startTime: string;
	endTime?: string;
	title: string;
	checked: boolean;
}

export default class TimedNotesPlugin extends Plugin {
	private readonly buttonContainers = new WeakSet<HTMLElement>();

	async onload(): Promise<void> {
		this.addRibbonIcon("clock", "Create timed note", () => {
			void this.createTimedNote();
		});
		this.addCommand({
			id: "create-timed-note",
			name: "Create timed note",
			callback: () => {
				void this.createTimedNote();
			},
		});

		const addSidebarButton = () => this.addSidebarButton();
		this.app.workspace.onLayoutReady(addSidebarButton);
		this.registerEvent(this.app.workspace.on("layout-change", addSidebarButton));
		this.addSidebarButton();
	}

	private addSidebarButton(): void {
		for (const leaf of this.app.workspace.getLeavesOfType("file-explorer")) {
			const container = leaf.view.containerEl;
			const buttonContainer = container.querySelector<HTMLElement>(".nav-buttons-container")
				?? container.querySelector<HTMLElement>(".nav-header");
			if (!buttonContainer || this.buttonContainers.has(buttonContainer)) {
				continue;
			}

			const button = buttonContainer.createEl("button", {
				cls: "clickable-icon nav-action-button",
				attr: { "aria-label": "Create timed note", type: "button" },
			});
			setIcon(button, "clock");
			this.registerDomEvent(button, "click", () => {
				void this.createTimedNote();
			});
			this.buttonContainers.add(buttonContainer);
			this.register(() => button.remove());
		}
	}

	private async createTimedNote(): Promise<void> {
		const now = new Date();
		const time = this.formatTime(now);
		const weekFolder = `${ROOT_FOLDER}/${this.getWeekFolderName(now)}`;
		const dayFolder = `${weekFolder}/${this.formatDateFolder(now)}`;

		try {
			await this.migrateLegacyNames();
			await this.ensureFolder(weekFolder);
			await this.renameLegacyDayFolders(weekFolder);
			await this.ensureFolder(dayFolder);

			const dailyIndexPath = `${dayFolder}/${DAY_INDEX}`;
			const previousIndex = this.app.vault.getAbstractFileByPath(dailyIndexPath);
			const previousContents = previousIndex instanceof TFile
				? await this.app.vault.read(previousIndex)
				: "";
			const checkedNotes = this.readCheckedNotes(previousContents);
			const notes = await this.getDayNotes(dayFolder, checkedNotes);
			const lastNote = notes.at(-1);
			const newNotePath = `${dayFolder}/${this.formatFileTime(time)}.md`;

			if (this.app.vault.getAbstractFileByPath(newNotePath)) {
				throw new Error(`A note already exists for ${time}.`);
			}

			const dateLine = `${this.formatWeekday(now)} - ${this.formatDisplayDate(now)}`;
			const newFile = await this.app.vault.create(
				newNotePath,
				`---

Navn: "Skriv inn navn"
Firma: "Skriv inn firmanavn"
Sak: "Skriv inn saksnummer"
---
> [!info] ${dateLine}
> Startet kl. **${time}**
# Notater

`,
			);

			if (lastNote && !lastNote.endTime) {
				const renamedNote = `${this.formatFileTime(lastNote.startTime)} - ${this.formatFileTime(time)}`;
				await this.app.fileManager.renameFile(
					lastNote.file,
					`${dayFolder}/${renamedNote}.md`,
				);
				if (lastNote.checked) {
					checkedNotes.add(renamedNote);
				}
			}

			const updatedNotes = await this.getDayNotes(dayFolder, checkedNotes);
			await this.writeIndex(dailyIndexPath, this.renderDailyIndex(now, updatedNotes));
			await this.writeIndex(
				`${weekFolder}/${WEEK_INDEX}`,
				this.renderWeeklyIndex(weekFolder, now),
			);
			await this.writeIndex(
				`${ROOT_FOLDER}/${MASTER_INDEX}`,
				this.renderMasterIndex(),
			);

			await this.app.workspace.getLeaf(false).openFile(newFile);
			new Notice(`Created timed note: ${time}`);
		} catch (error) {
			console.error("Failed to create timed note:", error);
			new Notice(error instanceof Error ? error.message : "Failed to create timed note.");
		}
	}

	private async ensureFolder(path: string): Promise<void> {
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFolder) {
			return;
		}
		if (existing) {
			throw new Error(`Cannot create folder because a file exists at ${path}.`);
		}

		const parent = path.substring(0, path.lastIndexOf("/"));
		if (parent && !this.app.vault.getAbstractFileByPath(parent)) {
			await this.ensureFolder(parent);
		}
		await this.app.vault.createFolder(path);
	}

	private async migrateLegacyNames(): Promise<void> {
		const legacyRoot = this.app.vault.getAbstractFileByPath(LEGACY_ROOT_FOLDER);
		const root = this.app.vault.getAbstractFileByPath(ROOT_FOLDER);
		if (legacyRoot) {
			if (!(legacyRoot instanceof TFolder)) {
				throw new Error(`Cannot migrate "${LEGACY_ROOT_FOLDER}" because it is not a folder.`);
			}
			if (root) {
				throw new Error(`Cannot migrate "${LEGACY_ROOT_FOLDER}" because "${ROOT_FOLDER}" already exists.`);
			}
			await this.app.fileManager.renameFile(legacyRoot, ROOT_FOLDER);
		}

		const notesFolder = this.app.vault.getAbstractFileByPath(ROOT_FOLDER);
		if (!(notesFolder instanceof TFolder)) {
			return;
		}

		await this.renameLegacyIndex(notesFolder, "Timed Notes.md", MASTER_INDEX);
		for (const child of [...notesFolder.children]) {
			if (!(child instanceof TFolder)) {
				continue;
			}

			const weekMatch = child.name.match(/^Week (\d{2})$/);
			if (weekMatch) {
				const newWeekPath = `${ROOT_FOLDER}/Uke ${weekMatch[1]}`;
				if (this.app.vault.getAbstractFileByPath(newWeekPath)) {
					throw new Error(`Cannot rename "${child.name}" because "${newWeekPath}" already exists.`);
				}
				await this.app.fileManager.renameFile(child, newWeekPath);
			}
		}

		for (const child of [...notesFolder.children]) {
			if (!(child instanceof TFolder) || !/^Uke \d{2}$/.test(child.name)) {
				continue;
			}
			await this.renameLegacyIndex(child, "Weekly Overview.md", WEEK_INDEX);
			for (const day of child.children) {
				if (day instanceof TFolder) {
					await this.renameLegacyIndex(day, "Daily Notes.md", DAY_INDEX);
				}
			}
		}
	}

	private async renameLegacyIndex(
		folder: TFolder,
		legacyName: string,
		localizedName: string,
	): Promise<void> {
		const legacyFile = folder.children.find(
			(child): child is TFile => child instanceof TFile && child.name === legacyName,
		);
		if (!legacyFile) {
			return;
		}

		const localizedPath = `${folder.path}/${localizedName}`;
		if (this.app.vault.getAbstractFileByPath(localizedPath)) {
			throw new Error(`Cannot rename "${legacyFile.path}" because "${localizedPath}" already exists.`);
		}
		await this.app.fileManager.renameFile(legacyFile, localizedPath);
	}

	private async renameLegacyDayFolders(weekFolder: string): Promise<void> {
		const folder = this.app.vault.getAbstractFileByPath(weekFolder);
		if (!(folder instanceof TFolder)) {
			return;
		}

		for (const child of [...folder.children]) {
			if (!(child instanceof TFolder)) {
				continue;
			}
			const match = child.name.match(/^(\d{2})(\d{2})(\d{4})$/);
			if (!match) {
				continue;
			}

			const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
			if (
				date.getFullYear() !== Number(match[3])
				|| date.getMonth() !== Number(match[2]) - 1
				|| date.getDate() !== Number(match[1])
			) {
				throw new Error(`Cannot migrate invalid date folder "${child.name}".`);
			}

			const newPath = `${weekFolder}/${this.formatDateFolder(date)}`;
			if (this.app.vault.getAbstractFileByPath(newPath)) {
				throw new Error(`Cannot rename "${child.name}" because "${newPath}" already exists.`);
			}
			await this.app.fileManager.renameFile(child, newPath);
		}
	}

	private async getDayNotes(
		dayFolder: string,
		checkedNotes: Set<string>,
	): Promise<NoteEntry[]> {
		const folder = this.app.vault.getAbstractFileByPath(dayFolder);
		if (!(folder instanceof TFolder)) {
			return [];
		}

		const entries: NoteEntry[] = [];
		for (const child of folder.children) {
			if (!(child instanceof TFile) || child.extension !== "md" || child.basename === DAY_INDEX) {
				continue;
			}

			const parsedName = this.parseTimeName(child.basename);
			if (!parsedName) {
				continue;
			}
			const contents = await this.app.vault.read(child);
			const heading = contents.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? "NOTATNAVN";
			entries.push({
				file: child,
				startTime: parsedName.startTime,
				endTime: parsedName.endTime,
				title: heading,
				checked: checkedNotes.has(child.basename),
			});
		}

		return entries.sort((a, b) => a.startTime.localeCompare(b.startTime));
	}

	private parseTimeName(name: string): { startTime: string; endTime?: string } | null {
		const match = name.match(/^(\d{2})-?(\d{2})(?: - (\d{2})-?(\d{2}))?$/);
		if (!match) {
			return null;
		}
		return {
			startTime: `${match[1]}:${match[2]}`,
			endTime: match[3] ? `${match[3]}:${match[4]}` : undefined,
		};
	}

	private readCheckedNotes(contents: string): Set<string> {
		const checked = new Set<string>();
		for (const match of contents.matchAll(/^- \[\s*([xX ])\s*\] \[\[([^\]]+)\]\]/gm)) {
			if (match[1].toLowerCase() === "x") {
				const linkTarget = match[2].split("|")[0];
				checked.add(linkTarget.split("/").at(-1) ?? linkTarget);
			}
		}
		return checked;
	}

	private renderDailyIndex(date: Date, notes: NoteEntry[]): string {
		const title = `${this.formatWeekday(date)} - ${this.formatDisplayDate(date)}`;
		const lines = notes.map((note) => {
			const displayTime = note.endTime
				? `${note.startTime} - ${note.endTime}`
				: note.startTime;
			return `- [${note.checked ? "x" : " "}] [[${note.file.basename}|${displayTime}]] - ${note.title}`;
		});
		return `# ${title}\n\n${lines.join("\n")}\n`;
	}

	private renderWeeklyIndex(weekFolder: string, date: Date): string {
		const folder = this.app.vault.getAbstractFileByPath(weekFolder);
		const days = folder instanceof TFolder
			? folder.children
				.filter((child): child is TFolder => child instanceof TFolder)
				.sort((a, b) => this.sortableDateFolder(a.name).localeCompare(this.sortableDateFolder(b.name)))
			: [];
		const links = days.map((day) => `- [[${day.name}/${DAY_INDEX}|${day.name}]]`);
		return `# ${this.getWeekFolderName(date)}\n\n${links.join("\n")}\n`;
	}

	private renderMasterIndex(): string {
		const folder = this.app.vault.getAbstractFileByPath(ROOT_FOLDER);
		const weeks = folder instanceof TFolder
			? folder.children
				.filter((child): child is TFolder => child instanceof TFolder && /^Uke \d{2}$/.test(child.name))
				.sort((a, b) => a.name.localeCompare(b.name))
			: [];
		const links = weeks.map((week) => `- [[${week.name}/${WEEK_INDEX}|${week.name}]]`);
		return `${links.join("\n")}\n`;
	}

	private async writeIndex(path: string, contents: string): Promise<void> {
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) {
			await this.app.vault.modify(existing, contents);
		} else if (existing) {
			throw new Error(`Cannot write index because a folder exists at ${path}.`);
		} else {
			await this.app.vault.create(path, contents);
		}
	}

	private formatTime(date: Date): string {
		return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
	}

	private formatFileTime(time: string): string {
		return time.replace(":", "");
	}

	private formatDateFolder(date: Date): string {
		return `${this.formatWeekday(date)} ${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}`;
	}

	private sortableDateFolder(name: string): string {
		const readableMatch = name.match(/^[^\s]+ (\d{2})\.(\d{2})$/);
		if (readableMatch) {
			return `${readableMatch[2]}${readableMatch[1]}`;
		}
		const legacyMatch = name.match(/^(\d{2})(\d{2})(\d{4})$/);
		return legacyMatch ? `${legacyMatch[3]}${legacyMatch[2]}${legacyMatch[1]}` : name;
	}

	private formatDisplayDate(date: Date): string {
		return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
	}

	private formatWeekday(date: Date): string {
		const weekday = new Intl.DateTimeFormat("nb-NO", { weekday: "long" }).format(date);
		return `${weekday[0].toLocaleUpperCase("nb-NO")}${weekday.slice(1)}`;
	}

	private getWeekFolderName(date: Date): string {
		const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
		const dayNumber = utcDate.getUTCDay() || 7;
		utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNumber);
		const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
		const week = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
		return `Uke ${String(week).padStart(2, "0")}`;
	}
}
