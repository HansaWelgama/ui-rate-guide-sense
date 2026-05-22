import { Outlet, NavLink, useNavigate } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import {
  FileSearch,
  History,
  LayoutDashboard,
  LogOut,
  Search,
  UserCircle2,
  BarChart3,
  Info,
} from "lucide-react";

export default function DashboardLayout() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "null");

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/auth/sign-in", { replace: true });
  };

  const navItems = [
    {
      title: "Dashboard",
      to: "/dashboard",
      icon: LayoutDashboard,
      end: true,
    },
    {
      title: "History",
      to: "/dashboard/history",
      icon: History,
    },
    {
      title: "Results",
      to: "/dashboard/results/demo-run",
      icon: FileSearch,
    },
  ];

  const infoItems = [
    {
      title: "About",
      to: "/dashboard/about",
      icon: Info,
    },
  ];

  return (
    <SidebarProvider>
      <Sidebar variant="inset">
        <SidebarHeader className="gap-3 border-b px-3 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold leading-none">
                  UIRateGuideSense
                </div>
              </div>
            </div>
            <SidebarTrigger />
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search runs..." className="h-9 pl-9" />
          </div>
        </SidebarHeader>

        <SidebarContent>
          {/* ── Workspace nav ── */}
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild>
                        <NavLink
                          to={item.to}
                          end={item.end}
                          className={({ isActive }) =>
                            [
                              "flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                              isActive
                                ? "bg-accent text-accent-foreground font-medium"
                                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                            ].join(" ")
                          }
                        >
                          <Icon className="h-4 w-4" />
                          <span>{item.title}</span>
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* ── Info nav ── */}
          <SidebarGroup>
            <SidebarGroupLabel>Info</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {infoItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild>
                        <NavLink
                          to={item.to}
                          className={({ isActive }) =>
                            [
                              "flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                              isActive
                                ? "bg-accent text-accent-foreground font-medium"
                                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                            ].join(" ")
                          }
                        >
                          <Icon className="h-4 w-4" />
                          <span>{item.title}</span>
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t">
          <div className="flex items-center gap-3 p-3">
            <Avatar className="h-9 w-9">
              <AvatarImage src="" alt={user?.name ?? "User"} />
              <AvatarFallback className="bg-muted text-muted-foreground">
                <UserCircle2 className="h-5 w-5" />
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {user?.name ?? "User"}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {user?.email ?? "No email available"}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="min-w-0">
        <div className="min-h-screen bg-background">
          <header className="flex h-14 items-center gap-3 border-b px-4">
            <SidebarTrigger />
            <div className="text-sm font-semibold">Dashboard</div>
          </header>

          <main className="p-4">
            <Outlet />
          </main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}