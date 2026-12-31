import { useState, useEffect } from 'react';
import Sidebar    from '../Sidebar.jsx';
import Header     from '../Header.jsx';
import ChatDrawer from '../chat/ChatDrawer.jsx';

function DashboardLayout({ children, theme, toggleTheme, hideHeader = false, hideSidebar = false, noPadding = false }) {
  const isDark = theme === 'dark';
  const [chatFriend, setChatFriend] = useState(null);

  const bg = isDark
    ? 'linear-gradient(160deg, #0E0E10 0%, #09090B 55%, #060607 100%)'
    : 'linear-gradient(160deg, #F4F4F6 0%, #EDEDEF 55%, #E7E7EA 100%)';

  /* Listen for custom event from any child page (e.g. Friends) */
  useEffect(() => {
    const handler = (e) => setChatFriend(e.detail);
    window.addEventListener('algomind:openchat', handler);
    return () => window.removeEventListener('algomind:openchat', handler);
  }, []);

  return (
    <div className="dashboard-layout min-h-screen flex" style={{ background: bg, color: isDark ? '#e3e2e5' : '#0F172A' }}>
      {!hideSidebar && (
        <Sidebar isDark={isDark} toggleTheme={toggleTheme} onOpenChat={(friend) => setChatFriend(friend)} />
      )}

      <div className="flex-grow min-w-0 flex flex-col min-h-screen overflow-x-clip">
        <div className="main-container flex flex-col flex-grow min-w-0">
          {!hideHeader && (
            <Header
              theme={theme}
              toggleTheme={toggleTheme}
              onOpenChat={(friend) => setChatFriend(friend)}
            />
          )}
          <main className={`w-full flex-grow page-enter ${noPadding ? 'p-0' : 'px-6 py-6'}`}>
            {children}
          </main>
        </div>
      </div>

      {/* Chat Drawer — self-contained, fetches its own messages */}
      {chatFriend && (
        <>
          <div
            className="fixed inset-0 z-[299] bg-black/30 backdrop-blur-sm"
            onClick={() => setChatFriend(null)}
          />
          <ChatDrawer
            friend={chatFriend}
            onClose={() => setChatFriend(null)}
            isDark={isDark}
          />
        </>
      )}
    </div>
  );
}

export default DashboardLayout;
