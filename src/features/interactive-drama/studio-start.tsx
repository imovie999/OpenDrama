import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function StudioStart() {
  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger
            render={<a href="https://isupervideo.com" target="_top" />}
            id="studio-brand"
            className="drama-brand-logo"
            aria-label="SuperVideo 返回创视台"
          />
          <TooltipContent side="bottom">返回创视台</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <nav className="studio-menu" aria-label="编辑器菜单" />
      <button type="button" data-menu="菜单" data-icon="menu" aria-label="菜单" />
    </>
  );
}
