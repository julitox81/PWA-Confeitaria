'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export interface Store {
  id: string;
  name: string;
  slug: string;
  phone: string;
  address: string | null;
  logo_url?: string | null;
  primary_color?: string | null;
  parent_id?: string | null;
  unit_type?: string | null;
}

interface StoreContextType {
  store: Store | null;
  stores: Store[];
  currentStoreId: string | null;
  setStoreId: (id: string) => void;
  loading: boolean;
}

const StoreContext = createContext<StoreContextType>({
  store: null,
  stores: [],
  currentStoreId: null,
  setStoreId: () => {},
  loading: true,
});

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [stores, setStores] = useState<Store[]>([]);
  const [currentStoreId, setCurrentStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUserStoreContext() {
      try {
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          setLoading(false);
          return;
        }

        // Busca os vínculos do usuário logado
        const { data: userStores, error: userStoresError } = await supabase
          .from('user_stores')
          .select('store_id, role')
          .eq('user_id', user.id);

        if (userStoresError || !userStores || userStores.length === 0) {
          console.error('Usuário não possui lojas vinculadas.');
          setLoading(false);
          return;
        }

        const isAdmin = userStores.some((us) => us.role === 'admin');
        const allowedStoreIds = userStores.map((us) => us.store_id);

        let storesData: Store[] | null = null;

        if (isAdmin) {
          // SE FOR ADMIN: Busca TODAS as lojas do sistema para gerenciar livremente
          const { data, error } = await supabase
            .from('stores')
            .select('*')
            .order('name', { ascending: true });
          
          if (!error) storesData = data;
        } else {
          // SE FOR STAFF: Busca apenas as lojas permitidas a ele
          const { data, error } = await supabase
            .from('stores')
            .select('*')
            .in('id', allowedStoreIds)
            .order('name', { ascending: true });
          
          if (!error) storesData = data;
        }

        if (storesData && storesData.length > 0) {
          setStores(storesData);
          setCurrentStoreId(storesData[0].id);
        }
      } catch (err) {
        console.error('Erro inesperado no contexto de lojas:', err);
      } finally {
        setLoading(false);
      }
    }

    loadUserStoreContext();
  }, []);

  const store = stores.find((s) => s.id === currentStoreId) || null;

  const setStoreId = (id: string) => {
    setCurrentStoreId(id);
  };

  return (
    <StoreContext.Provider value={{ store, stores, currentStoreId, setStoreId, loading }}>
      {children}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);