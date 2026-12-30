export type AppRoute = 'home' | 'library' | 'room' | 'admin';

interface TopBarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  hasActiveRoom: boolean;
}

export function TopBar({
  activeRoute,
  onNavigate,
  hasActiveRoom,
}: TopBarProps) {
  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: '大厅' },
    { id: 'library', label: '剧本库' },
    ...(hasActiveRoom ? [{ id: 'room' as AppRoute, label: '当前房间' }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#2A2F3D]/80 bg-[#0D0E12]/92 backdrop-blur-md">
      <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          onClick={() => onNavigate('home')}
          className="font-display text-xl font-bold tracking-[0.14em] text-[#F2EDE4] whitespace-nowrap shrink-0 transition-colors hover:text-[#C8A25A]"
        >
          谜局
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="flex items-center gap-4 text-sm sm:gap-7">
          {navItems.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`relative flex min-h-[44px] items-center whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#F2EDE4] font-medium'
                    : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#C8A25A]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
