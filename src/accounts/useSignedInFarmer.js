// The name the farmer pages greet: the signed-in farmer's own, or the sample farmer's. It is for the screen only; what
// goes to an AI model or a shared record keeps using the store's farmer.
import { useStore } from '../store';
import { useAccounts } from './AccountsProvider';

export function useSignedInFarmer() {
  const { L, farmer } = useStore();
  const { me } = useAccounts();
  const mine = me?.role === 'farmer' && !me.sample ? me : null;
  return { mine, name: mine?.name ?? L(farmer.name) };
}
