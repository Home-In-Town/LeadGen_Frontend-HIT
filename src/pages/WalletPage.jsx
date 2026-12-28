import CreditsCard from '../components/costing/CreditsCard';

// Wallet & billing: balance and status, how to add money, your prices, this month's usage and transaction history.
export default function WalletPage() {
  return (
    <div className="max-w-3xl mx-auto pb-28 sm:pb-8 animate-fade-in">
      <div className="mb-5">
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Wallet</h1>
        <p className="text-sm text-slate-700 dark:text-slate-300">Your balance, what things cost and what you have used.</p>
      </div>
      <CreditsCard />
    </div>
  );
}
