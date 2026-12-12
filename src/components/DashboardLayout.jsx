import BottomNav from './BottomNav';
import HakCipta from './HakCipta';

export default function DashboardLayout({ children, className = 'bg-[#f6fbff]' }) {
  return (
    <div className={`min-h-screen ${className}`}>
      {children}
      <HakCipta className="mt-6 px-5 pb-24 text-center" />
      <BottomNav />
    </div>
  );
}