export function defaultProjectName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `新建 ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
}

export function bindProjectDialog(
  dialog: HTMLDialogElement,
  local?: { supported: boolean; disk: boolean },
) {
  const trigger = document.getElementById("project-new")!;
  const title = dialog.querySelector("h2")!;
  const library = dialog.querySelector<HTMLElement>("[data-library]")!;
  const form = dialog.querySelector("form")!;
  const input = form.querySelector("input")!;
  const disk = form.querySelector<HTMLInputElement>('[value="disk"]')!;
  const hint = form.querySelector<HTMLElement>("[data-storage-hint]")!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const update = () => {
    input.maxLength = disk.checked ? 60 : 40;
    submit.textContent = disk.checked ? "选择位置并创建" : "创建项目";
    hint.textContent = !local?.supported
      ? "磁盘项目需在 HTTPS 或 localhost 下使用桌面版 Chrome 或 Edge。"
      : disk.checked
        ? "将在所选位置创建同名文件夹，保存剧情和素材。"
        : "仅保存在当前浏览器，清除站点数据会删除项目。";
  };
  if (local) {
    form.querySelector("fieldset")!.hidden = false;
    disk.disabled = !local.supported;
    disk.defaultChecked = local.disk && local.supported;
    form.querySelector<HTMLInputElement>('[value="browser"]')!.defaultChecked =
      !disk.defaultChecked;
    form.onchange = update;
  }
  function mode(create: boolean) {
    title.textContent = create ? "新建项目" : "项目库";
    library.hidden = create;
    form.hidden = !create;
    dialog.querySelector('[role="alert"]')!.textContent = "";
  }
  trigger.hidden = false;
  trigger.onclick = () => {
    if (dialog.open || dialog.inert) return;
    form.reset();
    update();
    input.placeholder = defaultProjectName();
    mode(true);
    dialog.showModal();
    input.focus();
  };
  form.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = () =>
    dialog.close();
  form.addEventListener(
    "submit",
    () => {
      input.value = input.value.trim() || defaultProjectName();
    },
    true,
  );
  dialog.addEventListener("cancel", (event) => {
    if (dialog.inert) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) mode(false);
  });
  return { form, input, disk };
}
