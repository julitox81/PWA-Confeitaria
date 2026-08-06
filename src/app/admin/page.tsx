/**
 * Arquivo: src/app/admin/page.tsx
 * Módulo: Painel Administrativo / Cockpit Master Multi-Tenant
 * Desenvolvido por: Júlio Carnicelli
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore, Store } from '@/context/StoreContext';
import { 
  MessageCircle, Clock, DollarSign, Store as StoreIcon, 
  ChevronRight, ChevronLeft, Plus, X, Menu, LayoutDashboard, 
  Kanban, Users, Settings, LogOut, AlertCircle, ShoppingBag,
  CheckCircle2, CreditCard, Tag, TrendingUp, Wallet, MapPin
} from 'lucide-react';
import { useRouter } from 'next/navigation';

interface OrderItem {
  product_name: string;
  quantity: number;
  customization_details: string;
}

interface Order {
  id: string;
  store_id: string;
  display_code: number;
  status: string;
  delivery_type: string;
  delivery_date: string;
  delivery_time: string;
  total_amount: number;
  original_total_amount?: number;
  deposit_amount: number;
  balance_due: number;
  payment_method?: string;
  delivery_address?: string;
  notes: string;
  customers: { name: string; phone: string };
  order_items: OrderItem[];
}

interface StoreBreakdown {
  storeId: string;
  storeName: string;
  count: number;
  grossRevenue: number;
  netRevenue: number;
  discounts: number;
  pendingBalance: number;
  collectedCash: number;
  realizedCash: number;
}

interface Product {
  id: string;
  store_id: string;
  name: string;
  base_price: number;
  is_active?: boolean;
}

const STATUS_COLUMNS = [
  { id: 'PENDING_PAYMENT', title: 'Aguardando Sinal', color: 'border-amber-400 bg-amber-50/50' },
  { id: 'CONFIRMED', title: 'Sinal Confirmado', color: 'border-blue-400 bg-blue-50/50' },
  { id: 'IN_PRODUCTION', title: 'Em Produção', color: 'border-purple-400 bg-purple-50/50' },
  { id: 'READY', title: 'Pronto p/ Saída', color: 'border-emerald-400 bg-emerald-50/50' },
  { id: 'DELIVERED', title: 'Entregue / Concluído', color: 'border-slate-400 bg-slate-100/60' },
];

const PAYMENT_METHODS = [
  { id: 'PIX', label: '⚡ Pix' },
  { id: 'CREDIT_CARD', label: '💳 Cartão de Crédito' },
  { id: 'DEBIT_CARD', label: '💳 Cartão de Débito' },
  { id: 'CASH', label: '💵 Dinheiro' },
];

export default function AdminCockpitPage() {
  const router = useRouter();
  const { store, stores, currentStoreId, setStoreId, loading: storeLoading } = useStore();
  
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedKanbanStore, setSelectedKanbanStore] = useState<string>('ALL');

  const [activeTab, setActiveTab] = useState<'kanban' | 'dashboard' | 'users' | 'settings'>('kanban');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Modais de Ação Financeira
  const [depositModalOrder, setDepositModalOrder] = useState<Order | null>(null);
  const [inputDepositVal, setInputDepositVal] = useState<string>('');
  const [minDepositAllowed, setMinDepositAllowed] = useState<number>(0);
  const [depositPaymentMethod, setDepositPaymentMethod] = useState<string>('PIX');

  const [deliverModalOrder, setDeliverModalOrder] = useState<Order | null>(null);
  const [inputSettleVal, setInputSettleVal] = useState<string>('');
  const [maxSettleAllowed, setMaxSettleAllowed] = useState<number>(0);
  const [settlePaymentMethod, setSettlePaymentMethod] = useState<string>('PIX');
  const [applyDiscountCheck, setApplyDiscountCheck] = useState<boolean>(false);

  // Estado do Dashboard
  const [dashboardData, setDashboardData] = useState({
    grossRevenue: 0,
    netRevenue: 0,
    totalDiscounts: 0,
    pendingBalance: 0,
    realizedCash: 0,
    totalOrders: 0,
    statusCounts: {
      pending: 0,
      confirmed: 0,
      inProduction: 0,
      ready: 0,
      delivered: 0,
    },
    storeBreakdown: [] as StoreBreakdown[],
  });
  const [dashLoading, setDashLoading] = useState(false);
  const [expandedStoreId, setExpandedStoreId] = useState<string | null>(null);

  // Form State Novo Pedido
  const [targetStoreForOrder, setTargetStoreForOrder] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState('DELIVERY');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().split('T')[0]);
  const [deliveryTime, setDeliveryTime] = useState('15:00');
  const [productName, setProductName] = useState('');
  const [productQuantity, setProductQuantity] = useState(1);
  const [customizationDetails, setCustomizationDetails] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [depositAmount, setDepositAmount] = useState('');

  // Estados de Endereço de Entrega
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [complement, setComplement] = useState('');
  const [cepLoading, setCepLoading] = useState(false);

  // Catálogo de Produtos State
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [showProductSuggestions, setShowProductSuggestions] = useState(false);

  useEffect(() => {
    const storeTitle = store?.name ? `${store.name} — Cockpit Master` : 'Cockpit Master';
    document.title = `${storeTitle} | Desenvolvido por Júlio Carnicelli`;
  }, [store?.name]);

  useEffect(() => {
    if (currentStoreId && selectedKanbanStore !== 'ALL') {
      setSelectedKanbanStore(currentStoreId);
    }
  }, [currentStoreId]);

  const fetchCatalogProducts = useCallback(async (storeId: string) => {
    if (!storeId) {
      setCatalogProducts([]);
      return;
    }
    const { data, error } = await supabase
      .from('products')
      .select('id, store_id, name, base_price')
      .eq('store_id', storeId)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (!error && data) {
      setCatalogProducts(data as Product[]);
    } else {
      setCatalogProducts([]);
    }
  }, []);

  useEffect(() => {
    if (targetStoreForOrder) {
      fetchCatalogProducts(targetStoreForOrder);
    }
  }, [targetStoreForOrder, fetchCatalogProducts]);

  // Função para consultar ViaCEP automática
  async function handleCepChange(e: React.ChangeEvent<HTMLInputElement>) {
    const rawCep = e.target.value.replace(/\D/g, '');
    setCep(rawCep);

    if (rawCep.length === 8) {
      setCepLoading(true);
      try {
        const response = await fetch(`https://viacep.com.br/ws/${rawCep}/json/`);
        const data = await response.json();

        if (!data.erro) {
          setStreet(data.logradouro || '');
          setNeighborhood(data.bairro || '');
        } else {
          alert('CEP não encontrado.');
        }
      } catch (err) {
        console.error('Erro ao buscar CEP:', err);
      } finally {
        setCepLoading(false);
      }
    }
  }

  const handleOpenModal = () => {
    if (selectedKanbanStore !== 'ALL') {
      setTargetStoreForOrder(selectedKanbanStore);
    } else if (store?.id) {
      setTargetStoreForOrder('');
    }
    setIsModalOpen(true);
  };

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('orders')
      .select(`
        *,
        customers (name, phone),
        order_items (product_name, quantity, customization_details)
      `)
      .order('display_code', { ascending: true });

    if (selectedKanbanStore !== 'ALL') {
      query = query.eq('store_id', selectedKanbanStore);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Erro ao buscar pedidos:', error);
      setOrders([]);
    } else {
      setOrders((data as Order[]) || []);
    }
    setLoading(false);
  }, [selectedKanbanStore]);

  useEffect(() => {
    if (!stores.length) return;
    fetchOrders();

    const channel = supabase
      .channel('admin-all-stores-orders-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        fetchOrders();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedKanbanStore, stores, fetchOrders]);

  const fetchDashboardMetrics = useCallback(async () => {
    setDashLoading(true);
    try {
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select('total_amount, original_total_amount, deposit_amount, balance_due, store_id, status');

      if (ordersError) throw ordersError;

      const { data: storesData, error: storesError } = await supabase
        .from('stores')
        .select('id, name');

      if (storesError) throw storesError;

      let gRevenue = 0;
      let nRevenue = 0;
      let tDiscounts = 0;
      let pBalance = 0;
      let rCash = 0;

      const statusCounts = {
        pending: 0,
        confirmed: 0,
        inProduction: 0,
        ready: 0,
        delivered: 0,
      };

      const storeMap: { [key: string]: StoreBreakdown } = {};

      storesData?.forEach((s) => {
        storeMap[s.id] = { 
          storeId: s.id, 
          storeName: s.name || 'Loja', 
          count: 0, 
          grossRevenue: 0,
          netRevenue: 0,
          discounts: 0,
          pendingBalance: 0,
          collectedCash: 0,
          realizedCash: 0,
        };
      });

      ordersData?.forEach((o) => {
        const net = Number(o.total_amount) || 0;
        const gross = Number(o.original_total_amount) || net;
        const disc = Math.max(0, gross - net);
        const dep = Number(o.deposit_amount) || 0;
        const status = o.status;

        let cashInHand = 0;
        let bal = 0;

        if (status === 'PENDING_PAYMENT') {
          cashInHand = 0;
          bal = net;
          statusCounts.pending++;
        } else if (status === 'DELIVERED') {
          cashInHand = net;
          bal = 0;
          statusCounts.delivered++;
        } else {
          cashInHand = Math.min(net, Math.max(0, dep));
          bal = Math.max(0, net - cashInHand);

          if (status === 'CONFIRMED') statusCounts.confirmed++;
          if (status === 'IN_PRODUCTION') statusCounts.inProduction++;
          if (status === 'READY') statusCounts.ready++;
        }

        gRevenue += gross;
        nRevenue += net;
        tDiscounts += disc;
        rCash += cashInHand;
        pBalance += bal;

        if (storeMap[o.store_id]) {
          storeMap[o.store_id].count += 1;
          storeMap[o.store_id].grossRevenue += gross;
          storeMap[o.store_id].netRevenue += net;
          storeMap[o.store_id].discounts += disc;
          storeMap[o.store_id].realizedCash += cashInHand;
          storeMap[o.store_id].collectedCash += cashInHand;
          storeMap[o.store_id].pendingBalance += bal;
        }
      });

      setDashboardData({
        grossRevenue: gRevenue,
        netRevenue: nRevenue,
        totalDiscounts: tDiscounts,
        pendingBalance: pBalance,
        realizedCash: rCash,
        totalOrders: ordersData?.length || 0,
        statusCounts,
        storeBreakdown: Object.values(storeMap),
      });
    } catch (err) {
      console.error('Erro ao carregar métricas:', err);
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      fetchDashboardMetrics();
    }
  }, [activeTab, fetchDashboardMetrics]);

  async function handleKanbanStoreChange(storeIdValue: string) {
    setSelectedKanbanStore(storeIdValue);
    if (storeIdValue !== 'ALL') {
      setStoreId(storeIdValue);
    }
  }

  async function handleAdvanceOrder(order: Order) {
    if (order.status === 'PENDING_PAYMENT') {
      const storeObj = stores.find(s => s.id === order.store_id);
      const minPercent = storeObj?.min_deposit_percent ?? 50;
      const requiredDeposit = (order.total_amount * minPercent) / 100;

      setMinDepositAllowed(requiredDeposit);
      setDepositModalOrder(order);
      setInputDepositVal(order.deposit_amount > 0 ? order.deposit_amount.toString() : requiredDeposit.toString());
      setDepositPaymentMethod(order.payment_method || 'PIX');
      return;
    }

    if (order.status === 'READY') {
      const remaining = Math.max(0, order.balance_due ?? (order.total_amount - order.deposit_amount));
      setMaxSettleAllowed(remaining);
      setDeliverModalOrder(order);
      setInputSettleVal(remaining.toString());
      setSettlePaymentMethod('PIX');
      setApplyDiscountCheck(false);
      return;
    }

    await updateOrderStatusDirect(order.id, order.status, 'next');
  }

  async function updateOrderStatusDirect(orderId: string, currentStatus: string, direction: 'next' | 'prev') {
    const currentIndex = STATUS_COLUMNS.findIndex((col) => col.id === currentStatus);
    const nextIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;

    if (nextIndex < 0 || nextIndex >= STATUS_COLUMNS.length) return;

    const newStatus = STATUS_COLUMNS[nextIndex].id;
    setUpdatingId(orderId);

    setOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? { ...ord, status: newStatus } : ord))
    );

    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', orderId);

    if (error) {
      console.error('Erro ao atualizar status:', error);
      fetchOrders();
    }

    setUpdatingId(null);
  }

  async function handleSaveDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!depositModalOrder) return;

    const val = parseFloat(inputDepositVal) || 0;

    if (val < minDepositAllowed) {
      alert(`O valor do sinal não pode ser menor que o mínimo exigido de R$ ${minDepositAllowed.toFixed(2)}.`);
      return;
    }

    if (val > depositModalOrder.total_amount) {
      alert(`O valor do sinal não pode ser maior do que o total do pedido (R$ ${depositModalOrder.total_amount.toFixed(2)}).`);
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await supabase.rpc('confirm_order_deposit', {
        p_order_id: depositModalOrder.id,
        p_deposit_amount: val,
        p_payment_method: depositPaymentMethod,
      });

      if (error) throw error;

      setDepositModalOrder(null);
      fetchOrders();
    } catch (err) {
      alert(`Erro ao salvar sinal: ${(err as Error)?.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelivery(e: React.FormEvent) {
    e.preventDefault();
    if (!deliverModalOrder) return;

    const val = parseFloat(inputSettleVal) || 0;
    const diff = maxSettleAllowed - val;

    if (val > maxSettleAllowed) {
      alert(`O valor de quitação não pode ultrapassar o saldo devedor restante de R$ ${maxSettleAllowed.toFixed(2)}.`);
      return;
    }

    if (val < 0) {
      alert('O valor do pagamento não pode ser negativo.');
      return;
    }

    if (diff > 0 && !applyDiscountCheck) {
      alert(`Atenção: O valor digitado deixa uma pendência de R$ ${diff.toFixed(2)}. Marque a opção de desconto para quitar.`);
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await supabase.rpc('complete_and_settle_order', {
        p_order_id: deliverModalOrder.id,
        p_settlement_amount: val,
        p_payment_method: settlePaymentMethod,
        p_apply_discount: applyDiscountCheck,
      });

      if (error) throw error;

      setDeliverModalOrder(null);
      fetchOrders();
    } catch (err) {
      alert(`Erro ao finalizar pedido: ${(err as Error)?.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();

    if (!targetStoreForOrder) {
      alert('Atenção: Selecione para qual empresa/loja este pedido pertence.');
      return;
    }

    setSubmitting(true);

    try {
      const total = parseFloat(totalAmount) || 0;
      const deposit = parseFloat(depositAmount) || 0;

      let formattedAddress = null;
      if (deliveryType === 'DELIVERY') {
        formattedAddress = `${street}, ${number} - ${neighborhood} (CEP: ${cep}) ${complement ? `- ${complement}` : ''}`;
      }

      const { error } = await supabase.rpc('create_full_order', {
        p_store_id: targetStoreForOrder,
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_delivery_type: deliveryType,
        p_delivery_date: deliveryDate,
        p_delivery_time: deliveryTime,
        p_total_amount: total,
        p_deposit_amount: deposit,
        p_product_name: productName,
        p_quantity: productQuantity,
        p_customization_details: customizationDetails,
        p_delivery_address: formattedAddress,
      });

      if (error) throw error;

      setIsModalOpen(false);
      resetForm();
      fetchOrders();
    } catch (err) {
      const errorMsg = (err as Error)?.message || 'Verifique os dados';
      console.error('Erro ao cadastrar pedido:', err);
      alert(`Erro ao cadastrar pedido: ${errorMsg}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  function resetForm() {
    setCustomerName('');
    setCustomerPhone('');
    setDeliveryType('DELIVERY');
    setDeliveryDate(new Date().toISOString().split('T')[0]);
    setDeliveryTime('15:00');
    setProductName('');
    setProductQuantity(1);
    setCustomizationDetails('');
    setTotalAmount('');
    setDepositAmount('');
    setCep('');
    setStreet('');
    setNumber('');
    setNeighborhood('');
    setComplement('');
    setTargetStoreForOrder('');
    setShowProductSuggestions(false);
  }

  function getStoreName(storeId: string) {
    const found = stores.find((s) => s.id === storeId);
    return found ? found.name : 'Loja';
  }

  function getWhatsAppLink(phone: string, customerName: string, code: number, status: string, balance: number) {
    const cleanPhone = phone?.replace(/\D/g, '') || '';
    let msg = `Olá *${customerName}*! Sobre o seu pedido *#${code}*: `;

    if (status === 'PENDING_PAYMENT') msg += 'Aguardamos a confirmação do sinal para iniciar a produção! 🎂';
    if (status === 'CONFIRMED') msg += 'Seu sinal foi recebido e seu pedido já está confirmado!';
    if (status === 'IN_PRODUCTION') msg += 'Seu pedido já entrou em produção na nossa cozinha!';
    if (status === 'READY') msg += `Seu pedido está pronto! ${balance > 0 ? `Lembrando que o saldo restante é R$ ${balance.toFixed(2)}.` : ''}`;
    if (status === 'DELIVERED') msg += 'Obrigado pela preferência! Esperamos que aproveite bastante!';

    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  }

  const selectedStoreObj = stores.find((s: Store) => s.id === targetStoreForOrder);
  const activeMinPercent = selectedStoreObj?.min_deposit_percent ?? 50;

  const numericTotal = parseFloat(totalAmount) || 0;
  const numericDeposit = parseFloat(depositAmount) || 0;
  const requiredDeposit = (numericTotal * activeMinPercent) / 100;
  const willBeConfirmed = numericTotal > 0 && numericDeposit >= requiredDeposit;

  const filteredProducts = catalogProducts.filter((p) =>
    p.name.toLowerCase().includes(productName.toLowerCase())
  );

  if (storeLoading) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-500 font-medium">Carregando Cockpit Master...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex relative overflow-x-hidden">
      {isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/50 z-30 md:hidden backdrop-blur-xs"
        />
      )}

      {/* SIDEBAR */}
      <aside className={`bg-slate-900 text-slate-300 w-64 flex flex-col justify-between transition-all duration-300 fixed inset-y-0 left-0 z-40 shadow-xl ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div>
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {store?.logo_url ? (
                <img src={store.logo_url} alt="Logo" className="w-9 h-9 rounded-lg object-cover bg-white p-0.5 shadow-sm" />
              ) : (
                <div className="bg-pink-600 p-2 rounded-lg text-white shadow-sm">
                  <StoreIcon className="w-5 h-5" />
                </div>
              )}
              <div>
                <span className="font-bold text-white text-xs tracking-wide block truncate max-w-[130px]">
                  {store?.name || 'SaaS Confeitarias'}
                </span>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                  {store?.unit_type || 'Cockpit Master'}
                </span>
              </div>
            </div>
            <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-slate-400 hover:text-white cursor-pointer p-1">
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-4 space-y-1">
            <button
              onClick={() => setActiveTab('kanban')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                activeTab === 'kanban' ? 'bg-pink-600 text-white' : 'hover:bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3">
                <Kanban className="w-4 h-4" /> Gestão de Pedidos
              </div>
              {orders.length > 0 && activeTab === 'kanban' && (
                <span className="bg-pink-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {orders.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                activeTab === 'dashboard' ? 'bg-pink-600 text-white' : 'hover:bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" /> Dashboard Consolidado
            </button>

            <button
              onClick={() => setActiveTab('users')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                activeTab === 'users' ? 'bg-pink-600 text-white' : 'hover:bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" /> Gestão de Usuários
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                activeTab === 'settings' ? 'bg-pink-600 text-white' : 'hover:bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" /> Configurações da Loja
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/10 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sair do Sistema
          </button>
        </div>
      </aside>

      {/* CONTEÚDO PRINCIPAL */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-300 w-full ${isSidebarOpen ? 'md:ml-64' : 'md:ml-0'}`}>
        <header className="bg-white border-b border-slate-200 p-4 flex items-center justify-between gap-4 sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="text-slate-600 hover:text-slate-900 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm md:text-base font-bold text-slate-800">
                  {activeTab === 'kanban' 
                    ? (selectedKanbanStore === 'ALL' ? '🌐 Todas as Lojas (Consolidado)' : (store?.name || "Cockpit Master")) 
                    : "Visão Executiva Global"}
                </h1>
                <span className="text-[10px] bg-purple-100 text-purple-700 font-bold px-2 py-0.5 rounded-full border border-purple-200">
                  ADMIN
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Gestão Global e Multi-Unidade</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {activeTab === 'kanban' && (
              <div className="hidden sm:flex items-center gap-2 bg-purple-50/50 border border-purple-200 px-3 py-1.5 rounded-lg">
                <span className="text-xs font-semibold text-purple-700">Unidade:</span>
                <select
                  value={selectedKanbanStore}
                  onChange={(e) => handleKanbanStoreChange(e.target.value)}
                  className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="ALL">🌐 Todas as Lojas (Consolidado)</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.unit_type || 'LOJA'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTab === 'dashboard' && (
              <div className="hidden sm:flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <span className="text-xs font-bold text-emerald-700">🌐 Consolidado de Todas as Lojas</span>
              </div>
            )}

            <button
              onClick={handleOpenModal}
              className="text-xs bg-pink-600 hover:bg-pink-700 text-white font-medium px-3 py-2 rounded-lg transition flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Novo Pedido
            </button>

            <button 
              onClick={activeTab === 'kanban' ? fetchOrders : fetchDashboardMetrics} 
              className="text-xs bg-slate-800 text-white px-3 py-2 rounded-lg hover:bg-slate-700 transition cursor-pointer hidden md:block"
            >
              Atualizar Dados
            </button>
          </div>
        </header>

        <main className="flex-1 p-6">
          {activeTab === 'kanban' && (
            <div>
              <div className="sm:hidden mb-4 bg-purple-50 border border-purple-200 p-3 rounded-lg flex items-center justify-between">
                <span className="text-xs font-semibold text-purple-700">Unidade Ativa:</span>
                <select
                  value={selectedKanbanStore}
                  onChange={(e) => handleKanbanStoreChange(e.target.value)}
                  className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="ALL">🌐 Todas as Lojas</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.unit_type || 'LOJA'})
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <div className="text-center py-12 text-slate-500 font-medium">Carregando pedidos do grupo...</div>
              ) : orders.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl shadow-xs border border-slate-200 text-center space-y-3">
                  <div className="w-12 h-12 bg-pink-50 text-pink-600 rounded-full flex items-center justify-center mx-auto font-bold text-base">
                    0
                  </div>
                  <h2 className="text-base font-bold text-slate-800">Nenhum pedido encontrado</h2>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Não há pedidos cadastrados para a visualização atual. Clique em <span className="font-semibold text-pink-600">"Novo Pedido"</span> acima para registrar a operação!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  {STATUS_COLUMNS.map((col, colIndex) => {
                    const colOrders = orders.filter((o) => o.status === col.id);
                    return (
                      <div key={col.id} className={`rounded-xl border-t-4 ${col.color} p-3 bg-slate-50/80 shadow-xs border border-slate-200 flex flex-col`}>
                        <div className="flex justify-between items-center mb-3">
                          <h2 className="font-semibold text-slate-700 text-xs md:text-sm">{col.title}</h2>
                          <span className="bg-slate-200 text-slate-700 text-xs px-2 py-0.5 rounded-full font-bold">
                            {colOrders.length}
                          </span>
                        </div>

                        <div className="space-y-3 flex-1">
                          {colOrders.map((order) => {
                            const total = order.total_amount || 0;
                            const originalTotal = order.original_total_amount || total;
                            const deposit = order.deposit_amount || 0;
                            const balance = order.balance_due ?? (total - deposit);
                            const hasDiscount = originalTotal > total;

                            const canGoBack = colIndex > 0 && order.status !== 'CONFIRMED' && order.status !== 'DELIVERED';
                            const canGoForward = colIndex < STATUS_COLUMNS.length - 1 && order.status !== 'DELIVERED';

                            return (
                              <div 
                                key={order.id} 
                                className={`bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs space-y-2 transition-all ${
                                  updatingId === order.id ? 'opacity-50 pointer-events-none' : ''
                                }`}
                              >
                                <div className="flex justify-between items-start">
                                  <span className="font-bold text-pink-600 text-sm">#{order.display_code}</span>
                                  <span className="text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-600 font-medium">
                                    {order.delivery_type === 'DELIVERY' ? '🛵 Entrega' : '🏪 Retirada'}
                                  </span>
                                </div>

                                {selectedKanbanStore === 'ALL' && (
                                  <div>
                                    <span className="inline-block text-[10px] bg-purple-100 text-purple-700 font-bold px-2 py-0.5 rounded-md border border-purple-200 truncate max-w-full">
                                      🏢 {getStoreName(order.store_id)}
                                    </span>
                                  </div>
                                )}

                                <h3 className="font-semibold text-slate-800 text-xs md:text-sm">{order.customers?.name}</h3>

                                {order.delivery_address && (
                                  <div className="text-[10px] text-slate-500 bg-slate-50 p-1.5 rounded border border-slate-100 flex items-start gap-1">
                                    <MapPin className="w-3 h-3 text-pink-600 shrink-0 mt-0.5" />
                                    <span className="truncate">{order.delivery_address}</span>
                                  </div>
                                )}

                                <div className="bg-slate-50 p-2 rounded text-xs text-slate-600 space-y-1 border border-slate-100">
                                  {order.order_items?.map((item, idx) => (
                                    <div key={idx}>
                                      <p className="font-medium text-slate-700">{item.quantity}x {item.product_name}</p>
                                      {item.customization_details && (
                                        <p className="text-[10px] text-slate-500 italic">{item.customization_details}</p>
                                      )}
                                    </div>
                                  ))}
                                </div>

                                <div className="space-y-1 pt-1 border-t border-slate-100 text-xs">
                                  <div className="flex items-center justify-between text-slate-600">
                                    <div className="flex items-center gap-1">
                                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                                      <span>{order.delivery_date} às {order.delivery_time?.substring(0, 5)}</span>
                                    </div>
                                    <div className="font-medium text-slate-500">
                                      Total:{' '}
                                      {hasDiscount && (
                                        <span className="line-through text-slate-400 text-[11px] mr-1">
                                          R$ {originalTotal.toFixed(2)}
                                        </span>
                                      )}
                                      <span className="font-bold text-slate-800">R$ {total.toFixed(2)}</span>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between text-[11px] pt-0.5">
                                    <span className="text-slate-500">
                                      Sinal: <strong className="text-slate-700">R$ {deposit.toFixed(2)}</strong>
                                    </span>
                                    {balance > 0 ? (
                                      <span className="font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                        Falta: R$ {balance.toFixed(2)}
                                      </span>
                                    ) : (
                                      <span className="font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                        <CheckCircle2 className="w-3 h-3" /> Quitado
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <a
                                  href={getWhatsAppLink(
                                    order.customers?.phone,
                                    order.customers?.name,
                                    order.display_code,
                                    order.status,
                                    balance
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full mt-2 flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-medium py-1.5 rounded-md transition"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  Avisar no WhatsApp
                                </a>

                                <div className="flex gap-1.5 pt-2 border-t border-slate-100">
                                  {canGoBack && (
                                    <button
                                      onClick={() => updateOrderStatusDirect(order.id, order.status, 'prev')}
                                      className="flex-1 flex items-center justify-center gap-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] py-1.5 px-2 rounded-md transition font-medium cursor-pointer"
                                    >
                                      <ChevronLeft className="w-3 h-3" /> Voltar
                                    </button>
                                  )}
                                  {canGoForward && (
                                    <button
                                      onClick={() => handleAdvanceOrder(order)}
                                      className={`flex-1 flex items-center justify-center gap-0.5 text-white text-[11px] py-1.5 px-2 rounded-md transition font-medium cursor-pointer ${
                                        order.status === 'PENDING_PAYMENT' 
                                          ? 'bg-amber-600 hover:bg-amber-700' 
                                          : order.status === 'READY'
                                          ? 'bg-emerald-600 hover:bg-emerald-700'
                                          : 'bg-slate-800 hover:bg-slate-900'
                                      }`}
                                    >
                                      {order.status === 'PENDING_PAYMENT' ? (
                                        'Confirmar Sinal'
                                      ) : order.status === 'READY' ? (
                                        'Entregar & Quitar'
                                      ) : (
                                        <>Avançar <ChevronRight className="w-3 h-3" /></>
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-800">Dashboard Executivo</h2>
                  <p className="text-xs text-slate-500">Visão em tempo real de caixa, saldo pendente e volume de produção</p>
                </div>
                <div className="text-xs bg-slate-100 font-semibold px-3 py-1.5 rounded-lg text-slate-700 border border-slate-200">
                  Total de Pedidos: <strong className="text-pink-600">{dashboardData.totalOrders}</strong>
                </div>
              </div>

              {dashLoading ? (
                <div className="text-center py-12 text-slate-500 font-medium">Calculando indicadores financeiros...</div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <div className="flex justify-between items-center text-emerald-600">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Caixa Realizado</span>
                        <Wallet className="w-4 h-4 text-emerald-600" />
                      </div>
                      <p className="text-2xl font-extrabold text-emerald-600">
                        R$ {(dashboardData.realizedCash ?? 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium">Dinheiro que efetivamente entrou</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <div className="flex justify-between items-center text-purple-600">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Saldo a Receber</span>
                        <Clock className="w-4 h-4 text-purple-600" />
                      </div>
                      <p className="text-2xl font-extrabold text-purple-600">
                        R$ {(dashboardData.pendingBalance ?? 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium">Pendente em sinais e entregas</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <div className="flex justify-between items-center text-slate-600">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Faturamento Líquido</span>
                        <TrendingUp className="w-4 h-4 text-slate-600" />
                      </div>
                      <p className="text-2xl font-extrabold text-slate-800">
                        R$ {(dashboardData.netRevenue ?? 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium">Total contratado (Caixa + Pendente)</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <div className="flex justify-between items-center text-amber-600">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Descontos</span>
                        <Tag className="w-4 h-4 text-amber-600" />
                      </div>
                      <p className="text-2xl font-extrabold text-amber-600">
                        R$ {(dashboardData.totalDiscounts ?? 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-amber-700 font-medium">
                        {dashboardData.grossRevenue > 0 
                          ? `${((dashboardData.totalDiscounts / dashboardData.grossRevenue) * 100).toFixed(1)}% do valor bruto`
                          : '0% do valor bruto'}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-3">
                    <h3 className="font-bold text-slate-800 text-sm">Status do Funil Operacional</h3>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      <div className="bg-amber-50/60 p-3 rounded-lg border border-amber-200 text-center">
                        <span className="text-[11px] font-semibold text-amber-800 block">Aguardando Sinal</span>
                        <p className="text-lg font-bold text-amber-900">{dashboardData.statusCounts?.pending ?? 0}</p>
                      </div>

                      <div className="bg-blue-50/60 p-3 rounded-lg border border-blue-200 text-center">
                        <span className="text-[11px] font-semibold text-blue-800 block">Sinal Confirmado</span>
                        <p className="text-lg font-bold text-blue-900">{dashboardData.statusCounts?.confirmed ?? 0}</p>
                      </div>

                      <div className="bg-purple-50/60 p-3 rounded-lg border border-purple-200 text-center">
                        <span className="text-[11px] font-semibold text-purple-800 block">Em Produção</span>
                        <p className="text-lg font-bold text-purple-900">{dashboardData.statusCounts?.inProduction ?? 0}</p>
                      </div>

                      <div className="bg-emerald-50/60 p-3 rounded-lg border border-emerald-200 text-center">
                        <span className="text-[11px] font-semibold text-emerald-800 block">Pronto p/ Saída</span>
                        <p className="text-lg font-bold text-emerald-900">{dashboardData.statusCounts?.ready ?? 0}</p>
                      </div>

                      <div className="bg-slate-100 p-3 rounded-lg border border-slate-200 text-center col-span-2 md:col-span-1">
                        <span className="text-[11px] font-semibold text-slate-700 block">Entregue / Concluído</span>
                        <p className="text-lg font-bold text-slate-800">{dashboardData.statusCounts?.delivered ?? 0}</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Desempenho Financeiro por Unidade</h3>
                      <p className="text-xs text-slate-500">Clique na unidade para expandir o detalhamento de caixa e receitas</p>
                    </div>

                    <div className="space-y-3">
                      {dashboardData.storeBreakdown.map((item, idx) => {
                        const isExpanded = expandedStoreId === item.storeId;
                        const count = item.count ?? 0;
                        const netRev = item.netRevenue ?? 0;
                        const cash = item.realizedCash ?? 0;
                        const pendingBal = item.pendingBalance ?? 0;
                        const avgTicket = count > 0 ? netRev / count : 0;
                        const storeNameDisplay = item.storeName || 'Unidade';

                        return (
                          <div key={idx} className="border border-slate-200 rounded-xl overflow-hidden transition">
                            <div 
                              onClick={() => setExpandedStoreId(isExpanded ? null : item.storeId)}
                              className="p-4 bg-slate-50/60 hover:bg-slate-100/80 flex items-center justify-between cursor-pointer transition"
                            >
                              <div className="flex items-center gap-3">
                                <div className="bg-pink-100 p-2 rounded-lg text-pink-600 font-bold text-xs">
                                  {storeNameDisplay.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <h4 className="font-bold text-slate-800 text-xs md:text-sm">{storeNameDisplay}</h4>
                                  <p className="text-[11px] text-slate-500">{count} pedido(s) registrado(s)</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-6">
                                <div className="text-right">
                                  <p className="text-xs font-bold text-emerald-600">R$ {cash.toFixed(2)}</p>
                                  <p className="text-[10px] text-slate-400">Caixa Entrado</p>
                                </div>
                                <span className="text-xs font-bold text-slate-400">
                                  {isExpanded ? '▲' : '▼'}
                                </span>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="p-4 bg-white border-t border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1">
                                  <span className="text-slate-400 font-medium">Faturamento Líquido</span>
                                  <p className="text-base font-bold text-slate-800">R$ {netRev.toFixed(2)}</p>
                                </div>

                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1">
                                  <span className="text-slate-400 font-medium">Ticket Médio</span>
                                  <p className="text-base font-bold text-slate-800">R$ {avgTicket.toFixed(2)}</p>
                                </div>

                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1">
                                  <span className="text-slate-400 font-medium">Saldo a Receber</span>
                                  <p className="text-base font-bold text-purple-600">R$ {pendingBal.toFixed(2)}</p>
                                </div>

                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1 flex items-center justify-between">
                                  <div>
                                    <span className="text-slate-400 font-medium block">Acessar Kanban</span>
                                    <p className="text-slate-600 font-semibold truncate max-w-[100px]">{storeNameDisplay}</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      handleKanbanStoreChange(item.storeId);
                                      setActiveTab('kanban');
                                    }}
                                    className="bg-pink-600 hover:bg-pink-700 text-white px-3 py-1.5 rounded-md font-medium transition cursor-pointer"
                                  >
                                    Acessar
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div className="bg-white p-8 rounded-2xl shadow-xs border border-slate-200 text-center space-y-3">
              <Users className="w-12 h-12 text-pink-600 mx-auto" />
              <h2 className="text-lg font-bold text-slate-800">Gestão de Usuários e Funcionários</h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Aqui você poderá cadastrar novos logins de funcionários e associá-los diretamente às suas respectivas lojas (`staff` ou `admin`).
              </p>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="bg-white p-8 rounded-2xl shadow-xs border border-slate-200 text-center space-y-3">
              <Settings className="w-12 h-12 text-pink-600 mx-auto" />
              <h2 className="text-lg font-bold text-slate-800">Configurações da Loja e Unidades</h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Gerencie dados cadastrais, telefones, logotipos e horários de funcionamento de cada filial do grupo.
              </p>
            </div>
          )}
        </main>

        <footer className="bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2 mt-auto">
          <span>© {new Date().getFullYear()} SaaS Confeitarias — Todos os direitos reservados.</span>
          <span className="font-medium text-slate-600">Desenvolvido por Júlio Carnicelli</span>
        </footer>
      </div>

      {/* MODAL 1: CONFIRMAR SINAL */}
      {depositModalOrder && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="flex justify-between items-center p-4 border-b border-slate-100 bg-amber-50/50">
              <h2 className="font-bold text-amber-900 text-sm flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-amber-600" /> Confirmar Sinal Recebido
              </h2>
              <button onClick={() => setDepositModalOrder(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDeposit} className="p-4 space-y-3">
              <p className="text-xs text-slate-600">
                Pedido <strong>#{depositModalOrder.display_code}</strong> de <strong>{depositModalOrder.customers?.name}</strong>.
              </p>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Valor Total do Pedido:</span>
                  <span className="font-bold text-slate-800">R$ {depositModalOrder.total_amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-amber-700 font-semibold pt-1 border-t border-slate-200">
                  <span>Mínimo Exigido para Sinal:</span>
                  <span>R$ {minDepositAllowed.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Valor do Sinal Recebido (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={minDepositAllowed}
                  max={depositModalOrder.total_amount}
                  required
                  value={inputDepositVal}
                  onChange={(e) => setInputDepositVal(e.target.value)}
                  className="w-full text-sm p-2.5 rounded-lg border border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-bold text-slate-900 bg-amber-50/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-amber-600" /> Forma de Pagamento do Sinal
                </label>
                <select
                  value={depositPaymentMethod}
                  onChange={(e) => setDepositPaymentMethod(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDepositModalOrder(null)}
                  className="text-xs px-3 py-2 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="text-xs px-4 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Salvando...' : 'Confirmar & Mover p/ Sinal Confirmado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: CONFIRMAR ENTREGA E QUITAÇÃO */}
      {deliverModalOrder && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="flex justify-between items-center p-4 border-b border-slate-100 bg-emerald-50/50">
              <h2 className="font-bold text-emerald-900 text-sm flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Confirmar Entrega e Quitação
              </h2>
              <button onClick={() => setDeliverModalOrder(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmDelivery} className="p-4 space-y-3">
              <p className="text-xs text-slate-600">
                Confirmar a entrega do pedido <strong>#{deliverModalOrder.display_code}</strong> de <strong>{deliverModalOrder.customers?.name}</strong>?
              </p>

              <div className="bg-emerald-50/60 p-3 rounded-lg border border-emerald-200 text-xs space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Valor Total do Pedido:</span>
                  <span className="font-bold text-slate-800">R$ {deliverModalOrder.total_amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Sinal Pago Anteriormente:</span>
                  <span className="font-medium text-slate-700">R$ {deliverModalOrder.deposit_amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-800 font-bold pt-1 border-t border-emerald-200">
                  <span>Saldo Devedor Restante:</span>
                  <span>R$ {maxSettleAllowed.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Valor do Pagamento Final (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={maxSettleAllowed}
                  required
                  value={inputSettleVal}
                  onChange={(e) => setInputSettleVal(e.target.value)}
                  className="w-full text-sm p-2.5 rounded-lg border border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-slate-900 bg-emerald-50/30"
                />
              </div>

              {/* Bloco de Desconto caso falte centavos/reais */}
              {maxSettleAllowed - parseFloat(inputSettleVal || '0') > 0 && (
                <div className="bg-amber-50 border border-amber-300 p-3 rounded-lg text-xs space-y-2">
                  <div className="flex items-start gap-2 text-amber-800">
                    <Tag className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Diferença de Valor Detectada!</p>
                      <p className="text-[11px] text-amber-700">
                        O pagamento é R$ {(maxSettleAllowed - parseFloat(inputSettleVal || '0')).toFixed(2)} menor que o saldo devedor.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 font-semibold text-amber-900 cursor-pointer pt-1 border-t border-amber-200">
                    <input
                      type="checkbox"
                      checked={applyDiscountCheck}
                      onChange={(e) => setApplyDiscountCheck(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded border-amber-400 focus:ring-emerald-500 cursor-pointer"
                    />
                    <span>Conceder Desconto e quitar pedido</span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600" /> Forma de Pagamento da Quitação
                </label>
                <select
                  value={settlePaymentMethod}
                  onChange={(e) => setSettlePaymentMethod(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeliverModalOrder(null)}
                  className="text-xs px-3 py-2 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || (maxSettleAllowed - parseFloat(inputSettleVal || '0') > 0 && !applyDiscountCheck)}
                  className="text-xs px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Processando...' : 'Confirmar Entrega & Quitar Saldo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE NOVO PEDIDO COM ENDEREÇO CONDICIONAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center p-4 border-b border-slate-100">
              <h2 className="font-bold text-slate-800 text-base">Cadastrar Novo Pedido</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-4 space-y-3 overflow-y-auto flex-1">
              <div className="bg-purple-50/70 p-3 rounded-lg border border-purple-200 space-y-1">
                <label className="block text-xs font-bold text-purple-900 flex items-center gap-1">
                  <StoreIcon className="w-3.5 h-3.5 text-purple-600" /> Empresa / Unidade de Destino *
                </label>
                <select
                  required
                  value={targetStoreForOrder}
                  onChange={(e) => setTargetStoreForOrder(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded border border-purple-300 bg-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                >
                  <option value="">-- Selecione obrigatoriamente uma empresa --</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.unit_type || 'LOJA'})
                    </option>
                  ))}
                </select>
                {!targetStoreForOrder && (
                  <p className="text-[10px] text-amber-600 font-medium flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3 h-3" /> Selecione qual filial receberá o pedido antes de salvar.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nome do Cliente</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Maria Souza"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 48999998888"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de Entrega</label>
                  <select
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 bg-white font-semibold"
                  >
                    <option value="DELIVERY">🛵 Entrega</option>
                    <option value="PICKUP">🏪 Retirada</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Data da Entrega</label>
                  <input
                    type="date"
                    required
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Horário Fechado</label>
                  <select
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 bg-white font-bold text-slate-800"
                  >
                    <option value="08:00">08:00</option>
                    <option value="09:00">09:00</option>
                    <option value="10:00">10:00</option>
                    <option value="11:00">11:00</option>
                    <option value="12:00">12:00</option>
                    <option value="13:00">13:00</option>
                    <option value="14:00">14:00</option>
                    <option value="15:00">15:00</option>
                    <option value="16:00">16:00</option>
                    <option value="17:00">17:00</option>
                    <option value="18:00">18:00</option>
                    <option value="19:00">19:00</option>
                    <option value="20:00">20:00</option>
                  </select>
                </div>
              </div>

              {/* CAMPOS CONDICIONAIS DE ENDEREÇO (SE FOR DELIVERY) */}
              {deliveryType === 'DELIVERY' && (
                <div className="bg-pink-50/50 p-3 rounded-lg border border-pink-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-pink-900 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-pink-600" /> Endereço de Entrega
                    </span>
                    {cepLoading && <span className="text-[10px] text-pink-600 animate-pulse">Buscando CEP...</span>}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">CEP</label>
                      <input
                        type="text"
                        maxLength={8}
                        placeholder="88000000"
                        value={cep}
                        onChange={handleCepChange}
                        className="w-full text-xs p-1.5 rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Rua / Logradouro</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Rua das Flores"
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        className="w-full text-xs p-1.5 rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Número</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 123"
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        className="w-full text-xs p-1.5 rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-pink-500 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Bairro</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Centro"
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        className="w-full text-xs p-1.5 rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Complemento</label>
                      <input
                        type="text"
                        placeholder="Apt 201"
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        className="w-full text-xs p-1.5 rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="border-t border-slate-100 pt-2 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 relative">
                    <label className="block text-xs font-medium text-slate-700 mb-1 flex items-center justify-between">
                      <span>Produto</span>
                      {catalogProducts.length > 0 && (
                        <span className="text-[10px] text-pink-600 font-semibold flex items-center gap-0.5">
                          <ShoppingBag className="w-2.5 h-2.5" /> {catalogProducts.length} no catálogo
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Busque no catálogo ou digite..."
                      value={productName}
                      onChange={(e) => {
                        setProductName(e.target.value);
                        setShowProductSuggestions(true);
                      }}
                      onFocus={() => setShowProductSuggestions(true)}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                    />

                    {showProductSuggestions && filteredProducts.length > 0 && (
                      <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-40 overflow-y-auto">
                        <div className="px-2 py-1 text-[10px] font-bold text-slate-400 bg-slate-50 uppercase tracking-wider border-b border-slate-100">
                          Sugestões do Catálogo
                        </div>
                        {filteredProducts.map((prod) => (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => {
                              setProductName(prod.name);
                              const computedTotal = prod.base_price * productQuantity;
                              setTotalAmount(computedTotal.toFixed(2));
                              setShowProductSuggestions(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-pink-50 flex justify-between items-center border-b border-slate-100 last:border-0 cursor-pointer"
                          >
                            <span className="font-semibold text-slate-800 truncate">{prod.name}</span>
                            <span className="text-pink-600 font-bold bg-pink-50 px-1.5 py-0.5 rounded text-[11px]">
                              R$ {prod.base_price.toFixed(2)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Qtd</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={productQuantity}
                      onChange={(e) => {
                        const newQty = parseInt(e.target.value) || 1;
                        setProductQuantity(newQty);
                        const match = catalogProducts.find(p => p.name.toLowerCase() === productName.toLowerCase());
                        if (match) {
                          setTotalAmount((match.base_price * newQty).toFixed(2));
                        }
                      }}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Detalhes / Observações</label>
                  <input
                    type="text"
                    placeholder="Ex: Recheio de ninho, topo escrito Parabéns"
                    value={customizationDetails}
                    onChange={(e) => setCustomizationDetails(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2 space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Valor Total (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="150.00"
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Sinal Pago (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="50.00"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 font-bold"
                    />
                  </div>
                </div>

                {numericTotal > 0 && (
                  <div className="text-[11px] p-2 rounded border flex items-center justify-between transition-all bg-slate-50 border-slate-200">
                    <span className="text-slate-600">
                      Mínimo da Loja ({activeMinPercent}%): <strong>R$ {requiredDeposit.toFixed(2)}</strong>
                    </span>
                    {willBeConfirmed ? (
                      <span className="text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                        ✓ Irá para "Sinal Confirmado"
                      </span>
                    ) : (
                      <span className="text-amber-700 font-bold bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                        ⚠ Irá para "Aguardando Sinal"
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-xs px-3 py-2 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !targetStoreForOrder}
                  className="text-xs px-4 py-2 rounded bg-pink-600 hover:bg-pink-700 text-white font-medium transition disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Salvando...' : 'Salvar Pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}