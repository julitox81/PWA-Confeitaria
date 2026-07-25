/**
 * Arquivo: src/app/admin/page.tsx
 * Módulo: Painel Administrativo / Cockpit Master Multi-Tenant
 * Desenvolvido por: Júlio Carnicelli
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/context/StoreContext';
import { 
  MessageCircle, Clock, DollarSign, Store as StoreIcon, 
  ChevronRight, ChevronLeft, Plus, X, Menu, LayoutDashboard, 
  Kanban, Users, Settings, LogOut 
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
  deposit_amount: number;
  balance_due: number;
  notes: string;
  customers: { name: string; phone: string };
  order_items: OrderItem[];
}

interface StoreBreakdown {
  storeId: string;
  storeName: string;
  count: number;
  revenue: number;
}

const STATUS_COLUMNS = [
  { id: 'PENDING_PAYMENT', title: 'Aguardando Sinal', color: 'border-amber-400 bg-amber-50/50' },
  { id: 'CONFIRMED', title: 'Sinal Confirmado', color: 'border-blue-400 bg-blue-50/50' },
  { id: 'IN_PRODUCTION', title: 'Em Produção', color: 'border-purple-400 bg-purple-50/50' },
  { id: 'READY', title: 'Pronto p/ Saída', color: 'border-emerald-400 bg-emerald-50/50' },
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

  const [dashboardData, setDashboardData] = useState({
    totalRevenue: 0,
    pendingBalance: 0,
    totalOrders: 0,
    storeBreakdown: [] as StoreBreakdown[],
  });
  const [dashLoading, setDashLoading] = useState(false);
  const [expandedStoreId, setExpandedStoreId] = useState<string | null>(null);

  // Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState('DELIVERY');
  const [deliveryTime, setDeliveryTime] = useState('15:00');
  const [productName, setProductName] = useState('');
  const [productQuantity, setProductQuantity] = useState(1);
  const [customizationDetails, setCustomizationDetails] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [depositAmount, setDepositAmount] = useState('');

  // Atualiza título da aba do navegador dinamicamente
  useEffect(() => {
    const storeTitle = store?.name ? `${store.name} — Cockpit Master` : 'Cockpit Master';
    document.title = `${storeTitle} | Desenvolvido por Júlio Carnicelli`;
  }, [store?.name]);

  useEffect(() => {
    if (currentStoreId && selectedKanbanStore !== 'ALL') {
      setSelectedKanbanStore(currentStoreId);
    }
  }, [currentStoreId]);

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
        .select('total_amount, balance_due, store_id, status');

      if (ordersError) throw ordersError;

      const { data: storesData, error: storesError } = await supabase
        .from('stores')
        .select('id, name');

      if (storesError) throw storesError;

      let totalRev = 0;
      let totalBal = 0;
      const storeMap: { [key: string]: StoreBreakdown } = {};

      storesData?.forEach((s) => {
        storeMap[s.id] = { storeId: s.id, storeName: s.name, count: 0, revenue: 0 };
      });

      ordersData?.forEach((o) => {
        totalRev += o.total_amount || 0;
        totalBal += o.balance_due || 0;

        if (storeMap[o.store_id]) {
          storeMap[o.store_id].count += 1;
          storeMap[o.store_id].revenue += o.total_amount || 0;
        }
      });

      setDashboardData({
        totalRevenue: totalRev,
        pendingBalance: totalBal,
        totalOrders: ordersData?.length || 0,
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

  async function updateOrderStatus(orderId: string, currentStatus: string, direction: 'next' | 'prev') {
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

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!store?.id) return;
    setSubmitting(true);

    try {
      const total = parseFloat(totalAmount) || 0;
      const deposit = parseFloat(depositAmount) || 0;
      const today = new Date().toISOString().split('T')[0];

      const { error } = await supabase.rpc('create_full_order', {
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_delivery_type: deliveryType,
        p_delivery_date: today,
        p_delivery_time: deliveryTime,
        p_total_amount: total,
        p_deposit_amount: deposit,
        p_product_name: productName,
        p_quantity: productQuantity,
        p_customization_details: customizationDetails,
      });

      if (error) throw error;

      setIsModalOpen(false);
      resetForm();
      fetchOrders();
    } catch (err: any) {
      console.error('Erro ao cadastrar pedido:', err);
      alert(`Erro ao cadastrar pedido: ${err.message || 'Verifique os dados'}`);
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
    setDeliveryTime('15:00');
    setProductName('');
    setProductQuantity(1);
    setCustomizationDetails('');
    setTotalAmount('');
    setDepositAmount('');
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

    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  }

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
              onClick={() => setIsModalOpen(true)}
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
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {STATUS_COLUMNS.map((col, colIndex) => {
                    const colOrders = orders.filter((o) => o.status === col.id);
                    return (
                      <div key={col.id} className={`rounded-xl border-t-4 ${col.color} p-4 bg-slate-50/80 shadow-xs border border-slate-200`}>
                        <div className="flex justify-between items-center mb-3">
                          <h2 className="font-semibold text-slate-700 text-sm">{col.title}</h2>
                          <span className="bg-slate-200 text-slate-700 text-xs px-2 py-0.5 rounded-full font-bold">
                            {colOrders.length}
                          </span>
                        </div>

                        <div className="space-y-3">
                          {colOrders.map((order) => (
                            <div 
                              key={order.id} 
                              className={`bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-2 transition-all ${
                                updatingId === order.id ? 'opacity-50 pointer-events-none' : ''
                              }`}
                            >
                              <div className="flex justify-between items-start">
                                <span className="font-bold text-pink-600 text-sm">#{order.display_code}</span>
                                <span className="text-xs bg-slate-100 px-2 py-0.5 rounded text-slate-600 font-medium">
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

                              <h3 className="font-semibold text-slate-800 text-sm">{order.customers?.name}</h3>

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

                              <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                                <div className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{order.delivery_time?.substring(0, 5)}</span>
                                </div>
                                <div className="flex items-center gap-1 font-semibold text-slate-700">
                                  <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>R$ {order.balance_due?.toFixed(2)} pendente</span>
                                </div>
                              </div>

                              <a
                                href={getWhatsAppLink(
                                  order.customers?.phone,
                                  order.customers?.name,
                                  order.display_code,
                                  order.status,
                                  order.balance_due
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full mt-2 flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-medium py-1.5 rounded-md transition"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                Avisar no WhatsApp
                              </a>

                              <div className="flex gap-2 pt-2 border-t border-slate-100">
                                {colIndex > 0 && (
                                  <button
                                    onClick={() => updateOrderStatus(order.id, order.status, 'prev')}
                                    className="flex-1 flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs py-1.5 px-2 rounded-md transition font-medium cursor-pointer"
                                  >
                                    <ChevronLeft className="w-3.5 h-3.5" /> Voltar
                                  </button>
                                )}
                                {colIndex < STATUS_COLUMNS.length - 1 && (
                                  <button
                                    onClick={() => updateOrderStatus(order.id, order.status, 'next')}
                                    className="flex-1 flex items-center justify-center gap-1 bg-slate-800 hover:bg-slate-900 text-white text-xs py-1.5 px-2 rounded-md transition font-medium cursor-pointer"
                                  >
                                    Avançar <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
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
              <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200">
                <h2 className="text-base font-bold text-slate-800">Dashboard Executivo Global</h2>
                <p className="text-xs text-slate-500">Métricas consolidadas de todas as unidades do grupo</p>
              </div>

              {dashLoading ? (
                <div className="text-center py-12 text-slate-500 font-medium">Calculando indicadores financeiros...</div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Faturamento Total do Grupo</p>
                      <p className="text-2xl font-extrabold text-slate-800">
                        R$ {dashboardData.totalRevenue.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-emerald-600 font-medium">Soma de todos os pedidos cadastrados</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Saldo Pendente a Receber</p>
                      <p className="text-2xl font-extrabold text-amber-600">
                        R$ {dashboardData.pendingBalance.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium">Valores a receber nas entregas/retiradas</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-200 space-y-1">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total de Pedidos</p>
                      <p className="text-2xl font-extrabold text-pink-600">
                        {dashboardData.totalOrders}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium">Volume geral de produção</p>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Visão Detalhada por Unidade / Filial</h3>
                      <p className="text-xs text-slate-500">Clique em uma unidade para expandir o resumo gerencial e financeiro específico</p>
                    </div>

                    <div className="space-y-3">
                      {dashboardData.storeBreakdown.map((item, idx) => {
                        const isExpanded = expandedStoreId === item.storeId;
                        const avgTicket = item.count > 0 ? item.revenue / item.count : 0;

                        return (
                          <div key={idx} className="border border-slate-200 rounded-xl overflow-hidden transition">
                            <div 
                              onClick={() => setExpandedStoreId(isExpanded ? null : item.storeId)}
                              className="p-4 bg-slate-50/60 hover:bg-slate-100/80 flex items-center justify-between cursor-pointer transition"
                            >
                              <div className="flex items-center gap-3">
                                <div className="bg-pink-100 p-2 rounded-lg text-pink-600 font-bold text-xs">
                                  {item.storeName.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <h4 className="font-bold text-slate-800 text-xs md:text-sm">{item.storeName}</h4>
                                  <p className="text-[11px] text-slate-500">{item.count} pedido(s) registrado(s)</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-6">
                                <div className="text-right">
                                  <p className="text-xs font-bold text-emerald-600">R$ {item.revenue.toFixed(2)}</p>
                                  <p className="text-[10px] text-slate-400">Faturamento Parcial</p>
                                </div>
                                <span className="text-xs font-bold text-slate-400">
                                  {isExpanded ? '▲' : '▼'}
                                </span>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="p-4 bg-white border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1">
                                  <span className="text-slate-400 font-medium">Ticket Médio por Pedido</span>
                                  <p className="text-base font-bold text-slate-800">R$ {avgTicket.toFixed(2)}</p>
                                </div>
                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1">
                                  <span className="text-slate-400 font-medium">Volume de Produção</span>
                                  <p className="text-base font-bold text-purple-600">{item.count} pedidos ativos</p>
                                </div>
                                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1 flex items-center justify-between">
                                  <div>
                                    <span className="text-slate-400 font-medium block">Ação Rápida</span>
                                    <p className="text-slate-600 font-semibold">Ir para o Kanban desta loja</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      handleKanbanStoreChange(item.storeId);
                                      setActiveTab('kanban');
                                    }}
                                    className="bg-pink-600 hover:bg-pink-700 text-white px-3 py-1.5 rounded-md font-medium transition cursor-pointer"
                                  >
                                    Acessar Loja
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

        {/* RODAPÉ PROFISSIONAL COM ASSINATURA */}
        <footer className="bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2 mt-auto">
          <span>© {new Date().getFullYear()} SaaS Confeitarias — Todos os direitos reservados.</span>
          <span className="font-medium text-slate-600">Desenvolvido por Júlio Carnicelli</span>
        </footer>
      </div>

      {/* MODAL DE NOVO PEDIDO */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="flex justify-between items-center p-4 border-b border-slate-100">
              <h2 className="font-bold text-slate-800 text-base">Cadastrar Novo Pedido ({store?.name})</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-4 space-y-3">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de Entrega</label>
                  <select
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 bg-white"
                  >
                    <option value="DELIVERY">🛵 Entrega</option>
                    <option value="PICKUP">🏪 Retirada</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Horário Prometido</label>
                  <input
                    type="time"
                    required
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Produto</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Bolo de Ninho com Morango"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Qtd</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={productQuantity}
                      onChange={(e) => setProductQuantity(parseInt(e.target.value) || 1)}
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

              <div className="border-t border-slate-100 pt-2 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Valor Total (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="150.00"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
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
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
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
                  disabled={submitting}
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