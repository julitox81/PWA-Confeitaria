/**
 * Arquivo: src/context/StoreContext.tsx
 * Módulo: Contexto Global Multi-Tenant
 * Desenvolvido por: Júlio Carnicelli
 */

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
  min_deposit_percent?: number; // % Mínimo de sinal configurável por loja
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
    async function loadContext() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setLoading(false);
          return;
        }

        // Buscamos os vínculos do usuário na tabela user_stores
        const { data: userStores } = await supabase
          .from('user_stores')
          .select('store_id, role')
          .eq('user_id', user.id);

        const isAdmin = userStores?.some((us) => us.role === 'admin');
        const allowedIds = userStores?.map((us) => us.store_id) || [];

        let query = supabase.from('stores').select('*').order('name', { ascending: true });

        // Se NÃO for admin e houver restrições, filtramos. 
        // Se for admin, a query roda sem filtro algum e traz TODAS as lojas cadastradas na base!
        if (!isAdmin && allowedIds.length > 0) {
          query = query.in('id', allowedIds);
        }

        const { data: storesData, error } = await query;

        if (!error && storesData && storesData.length > 0) {
          setStores(storesData);
          setCurrentStoreId((prev) => prev || storesData[0].id);
        }
      } catch (err) {
        console.error('Erro no contexto de lojas:', err);
      } finally {
        setLoading(false);
      }
    }

    loadContext();
  }, []);

  const store = stores.find((s) => s.id === currentStoreId) || stores[0] || null;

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