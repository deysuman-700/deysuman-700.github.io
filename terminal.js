const screen = document.getElementById("screen");
const form = document.getElementById("terminalForm");
const input = document.getElementById("terminalInput");
const clock = document.getElementById("clock");
const promptText = document.getElementById("promptText");

const history = [];
let historyIndex = -1;

/*
 * Virtual filesystem
 * ------------------
 * This is intentionally a browser-side filesystem model.
 * It looks and behaves like a small Unix shell, but it does not
 * access the user's real computer filesystem.
 */

const HOME = "/home/suman";
const researchPath = `${HOME}/research`;
let currentPath = researchPath;

const filesystem = {
  type: "dir",
  children: {
    home: {
      type: "dir",
      children: {
        suman: {
          type: "dir",
          children: {
            research: {
              type: "dir",
              children: {
                "about.txt": {
                  type: "file",
                  content: [
                    "Suman Dey",
                    "Postdoctoral Researcher",
                    "Technische Universität Braunschweig, Germany",
                    "",
                    "Research interests:",
                    "  relativistic plasmas",
                    "  astroparticle physics",
                    "  gamma-ray cascades",
                    "  intergalactic magnetic fields",
                    "  particle-in-cell simulations"
                  ]
                },
                "research.txt": {
                  type: "file",
                  content: [
                    "RESEARCH",
                    "--------",
                    "01  Relativistic pair beams",
                    "02  Oblique plasma instabilities",
                    "03  Weibel / current-filamentation instability",
                    "04  Electromagnetic cascades",
                    "05  Intergalactic magnetic-field constraints",
                    "06  PIC simulation methods"
                  ]
                },
                "projects.txt": {
                  type: "file",
                  content: [
                    "PROJECTS",
                    "--------",
                    "EPOCH / Smilei PIC simulations",
                    "CRPropa gamma-ray propagation",
                    "MAGNUS particle-in-cell code"
                  ]
                },
                "contact.txt": {
                  type: "file",
                  content: [
                    "CONTACT",
                    "-------",
                    { text: "GitHub · deysuman-700", href: "https://github.com/deysuman-700" },
                    { text: "ORCID · 0000-0003-1029-3807", href: "https://orcid.org/0000-0003-1029-3807" }
                  ]
                },
                publications: {
                  type: "dir",
                  children: {
                    "README.txt": {
                      type: "file",
                      content: [
                        "PUBLICATIONS",
                        "------------",
                        { text: "View my publications on INSPIRE HEP", href: "https://inspirehep.net/authors/2633430" }
                      ]
                    }
                  }
                },
                teaching: {
                  type: "dir",
                  children: {
                    "README.txt": {
                      type: "file",
                      content: [
                        "TEACHING",
                        "--------",
                        "Quantum Mechanics II",
                        "Physics for Nanoscience",
                        "Mathematical foundations of physics"
                      ]
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
};

function splitPath(path) {
  return path.split("/").filter(Boolean);
}

function normalizePath(path) {
  if (!path) return currentPath;

  let absolute;

  if (path === "~" || path.startsWith("~/")) {
    absolute = HOME + path.slice(1);
  } else if (path.startsWith("/")) {
    absolute = path;
  } else {
    absolute = currentPath.replace(/\/+$/, "") + "/" + path;
  }

  const parts = [];

  for (const part of absolute.split("/")) {
    if (!part || part === ".") continue;

    if (part === "..") {
      parts.pop();
    } else {
      parts.push(part);
    }
  }

  return "/" + parts.join("/");
}

function getNode(path) {
  const normalized = normalizePath(path);

  if (normalized === "/") return filesystem;

  let node = filesystem;

  for (const part of splitPath(normalized)) {
    if (!node || node.type !== "dir" || !node.children[part]) {
      return null;
    }
    node = node.children[part];
  }

  return node;
}

function displayPath(path) {
  const normalized = normalizePath(path);

  if (normalized === HOME) return "~";
  if (normalized.startsWith(HOME + "/")) {
    return "~" + normalized.slice(HOME.length);
  }

  return normalized;
}

function shellPrompt() {
  const shown = displayPath(currentPath);
  return `suman@research:${shown}$`;
}

function updatePrompt() {
  promptText.textContent = shellPrompt();
  document.title = `suman@research:${displayPath(currentPath)}`;
}

function addBlock(lines, type = "line") {
  const block = document.createElement("div");
  block.className = "output-block";

  lines.forEach(line => {
    const row = document.createElement("div");

    if (type === "error") row.className = "output-error";
    else if (type === "muted") row.className = "output-muted";
    else row.className = "output-line";

    if (typeof line === "string") {
      row.textContent = line;
    } else {
      const link = document.createElement("a");
      link.className = "accent";
      link.href = line.href;
      link.textContent = line.text;
      row.appendChild(link);
    }

    block.appendChild(row);
  });

  screen.appendChild(block);
  screen.scrollTop = screen.scrollHeight;
}

function addCommand(command) {
  const div = document.createElement("div");
  div.className = "output-command";
  div.textContent = `${shellPrompt()} ${command}`;
  screen.appendChild(div);
}

function commandLs(pathArg = ".") {
  const node = getNode(pathArg);

  if (!node) {
    addBlock([`ls: ${pathArg}: No such file or directory`], "error");
    return;
  }

  if (node.type === "file") {
    addBlock([pathArg]);
    return;
  }

  const names = Object.entries(node.children)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, child]) => child.type === "dir" ? `${name}/` : name);

  addBlock(names);
}

function commandLongLs(pathArg = ".") {
  const node = getNode(pathArg);

  if (!node) {
    addBlock([`ls: ${pathArg}: No such file or directory`], "error");
    return;
  }

  if (node.type === "file") {
    addBlock([`-rw-r--r--  ${pathArg}`]);
    return;
  }

  const names = Object.entries(node.children)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, child]) => {
      if (child.type === "dir") {
        return `drwxr-xr-x  ${name}/`;
      }
      return `-rw-r--r--  ${name}`;
    });

  addBlock(names);
}

function commandCd(pathArg) {
  const target = pathArg || "~";
  const normalized = normalizePath(target);
  const node = getNode(normalized);

  if (!node) {
    addBlock([`cd: ${target}: No such file or directory`], "error");
    return;
  }

  if (node.type !== "dir") {
    addBlock([`cd: ${target}: Not a directory`], "error");
    return;
  }

  currentPath = normalized;
  updatePrompt();
}

function commandCat(pathArg) {
  if (!pathArg) {
    addBlock(["usage: cat <file>"], "error");
    return;
  }

  const node = getNode(pathArg);

  if (!node) {
    addBlock([`cat: ${pathArg}: No such file or directory`], "error");
    return;
  }

  if (node.type !== "file") {
    addBlock([`cat: ${pathArg}: Is a directory`], "error");
    return;
  }

  addBlock(node.content);
}

function showSection(name) {
  const aliases = {
    about: "about.txt",
    research: "research.txt",
    projects: "projects.txt",
    contact: "contact.txt"
  };

  const filename = aliases[name];

  if (filename) {
    commandCat(`${researchPath}/${filename}`);
    return;
  }

  if (name === "publications" || name === "teaching") {
    commandCd(`${researchPath}/${name}`);
    commandLs(".");
    if (name === "publications") commandCat("README.txt");
    return;
  }

  addBlock([`open: ${name}: section not found`], "error");
}

function execute(raw) {
  const command = raw.trim();
  if (!command) return;

  history.push(command);
  historyIndex = history.length;

  addCommand(command);

  const parts = command.split(/\s+/);
  const base = parts[0].toLowerCase();
  const arg = parts.slice(1).join(" ");

  if (base === "clear") {
    screen.innerHTML = "";
    return;
  }

  if (base === "help") {
    addBlock([
      "AVAILABLE COMMANDS",
      "------------------",
      "ls [path]           list files/directories",
      "ls -la [path]       detailed listing",
      "cd <directory>      change directory",
      "cd ..               go to parent directory",
      "cd ~                go to home directory",
      "cd /                go to filesystem root",
      "pwd                 print current directory",
      "cat <file>          read a file",
      "open <section>      open a research section",
      "about               show profile",
      "research            show research",
      "projects            show projects",
      "publications        show the publication link",
      "teaching            enter teaching/",
      "contact             show contact details",
      "whoami              identify user",
      "date                show system date/time",
      "clear               clear the screen"
    ]);
    return;
  }

  if (base === "ls") {
    let path = ".";
    let long = false;

    for (const token of parts.slice(1)) {
      if (token === "-la" || token === "-al" || token === "-l" || token === "-a") {
        long = true;
      } else {
        path = token;
      }
    }

    if (long) commandLongLs(path);
    else commandLs(path);

    return;
  }

  if (base === "cd") {
    commandCd(arg);
    return;
  }

  if (base === "pwd") {
    addBlock([currentPath]);
    return;
  }

  if (base === "whoami") {
    addBlock([
      "suman",
      "astroparticle physics researcher"
    ]);
    return;
  }

  if (base === "date") {
    addBlock([new Date().toString()]);
    return;
  }

  if (base === "cat") {
    commandCat(arg);
    return;
  }

  if (base === "open") {
    if (!arg) {
      addBlock(["usage: open <section>"], "error");
      return;
    }
    showSection(arg.toLowerCase());
    return;
  }

  if (base === "about" || base === "research" || base === "projects" ||
      base === "publications" || base === "teaching" || base === "contact") {
    showSection(base);
    return;
  }

  addBlock([
    `${base}: command not found`,
    "Type 'help' for available commands."
  ], "error");
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const command = input.value;
  input.value = "";
  execute(command);
});

input.addEventListener("keydown", event => {
  if (event.key === "ArrowUp") {
    event.preventDefault();
    if (!history.length) return;

    historyIndex = Math.max(0, historyIndex - 1);
    input.value = history[historyIndex] || "";
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (!history.length) return;

    historyIndex = Math.min(history.length, historyIndex + 1);
    input.value = history[historyIndex] || "";
  }

  if (event.key === "Tab" && !event.shiftKey) {
    event.preventDefault();

    const commandPart = input.value.trim();
    const tokens = commandPart.split(/\s+/);

    if (tokens.length <= 1) {
      const commands = [
        "ls", "pwd", "cd", "whoami", "cat", "open",
        "about", "research", "projects", "publications",
        "teaching", "contact", "help", "date", "clear"
      ];

      const current = tokens[0].toLowerCase();
      const match = commands.find(
        cmd => cmd.startsWith(current) && cmd !== current
      );

      if (match) input.value = match;
      return;
    }

    const prefix = tokens.slice(0, -1).join(" ");
    const partial = tokens[tokens.length - 1].toLowerCase();

    const node = getNode(".");
    const names = node?.type === "dir"
      ? Object.keys(node.children)
      : [];

    const match = names.find(name => name.toLowerCase().startsWith(partial));

    if (match) {
      input.value = `${prefix} ${match}`;
    }
  }

  if (event.key === "Escape") {
    screen.innerHTML = "";
    input.value = "";
  }
});

document.addEventListener("click", event => {
  if (!event.target.closest("a")) input.focus();
});

function updateClock() {
  clock.textContent = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date());
}

updatePrompt();
updateClock();
setInterval(updateClock, 1000);
