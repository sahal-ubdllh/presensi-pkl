import BottomNav from './BottomNav';
import HakCipta from './HakCipta';

export default function DashboardLayout({ children, className = 'bg-[#f6fbff]' }) {
  return (
    <div className={`min-h-screen ${className} pb-24`}>
      {children}
      <HakCipta className="mx-auto mt-10 max-w-6xl px-5 text-center" />
      <BottomNav />
    </div>
  );
}