import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../../data/usaplConstants.js';
import { createVegasCupStore } from '../services/vegasCupStore.js';

export const vegasCupStore = createVegasCupStore(supabase, USAPL_TENANT_ID);
