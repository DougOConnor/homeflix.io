import {Avatar, Divider, Listbox, ListboxItem, Tooltip, Popover, PopoverTrigger, PopoverContent} from "@heroui/react";
import React from "react";
import { Icon } from '@iconify/react';
import {useNavigate, useLocation} from "react-router-dom";
import { theaterIcon } from '../utils/branding';

const AccountMenu = ({ email, placement, onViewSite, onLogout }) => {
    const [isOpen, setIsOpen] = React.useState(false);
    return (
      <Popover placement={placement} isOpen={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger>
          <Avatar
            as="button"
            aria-label="Account menu"
            isBordered
            radius="full"
            size="sm"
            name={email}
            classNames={{base: "bg-primary/20 text-primary cursor-pointer flex-shrink-0"}}
          />
        </PopoverTrigger>
        <PopoverContent>
          <p className="md:hidden text-xs text-foreground/50 px-3 pt-2 max-w-56 truncate">{email}</p>
          <Listbox aria-label="User actions" className="text-foreground" onAction={() => setIsOpen(false)}>
            <ListboxItem
              key="view-site"
              startContent={<Icon icon="solar:tv-linear" height={18} />}
              onClick={onViewSite}
            >
              View Site
            </ListboxItem>
            <ListboxItem
              key="logout"
              color="danger"
              className="text-danger"
              startContent={<Icon icon="solar:logout-2-linear" height={18} />}
              onClick={onLogout}
            >
              Logout
            </ListboxItem>
          </Listbox>
        </PopoverContent>
      </Popover>
    );
}

// Admin shell: collapsible sidebar on desktop; top bar + bottom tabs on phones.
const Sidebar = (props) => {
    const [showFullSidebar, setShowFullSidebar] = React.useState(true);
    const navigate = useNavigate();
    const location = useLocation();

    const theaterName = props.info && props.info.theater_name ? props.info.theater_name : "Homeflix";
    const items = Object.keys(props.sidebarItems).map((key) => ({ key, ...props.sidebarItems[key] }));

    const active = items.find((item) =>
      [item.path, ...(item.alsoActiveOn || [])].some((path) => location.pathname.startsWith(path))
    );
    const activeKey = active ? active.key : null;

    if (!props.user.user_id) {
      return <div>{props.children}</div>;
    }

    const accountMenu = (placement) => (
      <AccountMenu
        email={props.user.email}
        placement={placement}
        onViewSite={() => navigate("/")}
        onLogout={props.logout}
      />
    );

    return (
      <div className="flex flex-col md:flex-row min-h-screen">
        {/* Phone: top bar */}
        <header className="md:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-3 bg-background/90 backdrop-blur-md border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Icon icon={theaterIcon(props.info)} className="text-primary flex-shrink-0" height={24} />
            <p className="font-marquee text-xl text-foreground tracking-wider truncate">{theaterName}</p>
          </div>
          {accountMenu("bottom-end")}
        </header>

        {/* Desktop: sidebar */}
        <aside className={"hidden md:flex flex-col flex-shrink-0 border-r border-white/10 bg-content1/50 h-screen sticky top-0 justify-between transition-all " + (showFullSidebar ? "w-72" : "w-20")}>
          <button
            type="button"
            aria-label={showFullSidebar ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => setShowFullSidebar(!showFullSidebar)}
            className="rounded-full w-6 h-6 border border-white/20 bg-content2 absolute -right-3 top-6 flex items-center justify-center cursor-pointer z-20 hover:bg-content3 transition-colors"
          >
            <Icon icon={showFullSidebar ? "solar:alt-arrow-left-linear" : "solar:alt-arrow-right-linear"} height={14} className="text-foreground/60" />
          </button>
          <div>
            <div className={"p-4 h-16 flex flex-row items-center gap-2 " + (!showFullSidebar ? "justify-center" : "")}>
              <Icon icon={theaterIcon(props.info)} className="text-primary flex-shrink-0" height={26} />
              {
                showFullSidebar ?
                <p className="font-marquee text-xl text-foreground tracking-wider truncate">{theaterName}</p>
                : null
              }
            </div>
            <Divider className="bg-white/10"/>
          </div>
          <div className="overflow-y-auto h-full no-scrollbar">
            <Listbox
              className={showFullSidebar ? "p-4" : "p-2"}
              aria-label="Admin navigation"
              variant="flat"
              hideSelectedIcon={true}
              selectionMode="none"
            >
              {
                items.map((item) => (
                  <ListboxItem
                    key={item.key}
                    textValue={item.title}
                    className={"mb-1 " + (item.key === activeKey ? "bg-primary/15 text-primary" : "text-foreground/70")}
                    onClick={() => navigate(item.path)}
                  >
                    <Tooltip placement="right" content={item.title} offset={20} isDisabled={showFullSidebar}>
                      <div className={"flex flex-row items-center py-1 " + (!showFullSidebar ? "justify-center" : "")}>
                        <Icon icon={item.icon} className="flex flex-shrink-0" height={22} />
                        {showFullSidebar ? <p className="ml-3 text-sm font-medium">{item.title}</p> : null}
                      </div>
                    </Tooltip>
                  </ListboxItem>
                ))
              }
            </Listbox>
          </div>
          <div>
            <Divider className="bg-white/10"/>
            <div className={"p-4 flex flex-row items-center " + (!showFullSidebar ? "justify-center" : "")}>
              {accountMenu("top-end")}
              {
                showFullSidebar ?
                <div className="flex flex-col ml-3 min-w-0">
                  <p className="text-sm truncate">{props.user.email}</p>
                  <p className="text-xs text-foreground/40">Admin</p>
                </div>
                : null
              }
            </div>
          </div>
        </aside>

        {/* Bottom padding keeps content clear of the phone tab bar */}
        <div className="w-full min-w-0 flex-1 pb-16 md:pb-0">
          {props.children}
        </div>

        {/* Phone: bottom tabs */}
        <nav
          aria-label="Admin navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 flex bg-content1/95 backdrop-blur-md border-t border-white/10"
          style={{paddingBottom: 'env(safe-area-inset-bottom)'}}
        >
          {
            items.map((item) => {
              const isActive = item.key === activeKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => navigate(item.path)}
                  className={"relative flex-1 min-w-0 h-16 flex flex-col items-center justify-center gap-1 transition-colors " + (isActive ? "text-primary-400" : "text-foreground/60")}
                >
                  {isActive ? <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" /> : null}
                  <Icon icon={item.icon} height={24} />
                  <span className="text-[11px] font-medium leading-none">{item.shortTitle || item.title}</span>
                </button>
              );
            })
          }
        </nav>
      </div>
    );
};

export default Sidebar;
