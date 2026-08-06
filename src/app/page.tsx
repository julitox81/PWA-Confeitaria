/**
 * Arquivo: src/app/page.tsx
 * Módulo: Painel Operacional da Cozinha (Kanban)
 * Desenvolvido por: Júlio Carnicelli
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/context/StoreContext';
import { useRouter } from 'next/navigation';
import { 
  MessageCircle, Clock, DollarSign, Store as StoreIcon, 
  ChevronRight, ChevronLeft, Plus, X, LogOut, MapPin, 
  ShoppingBag, CheckCircle2, CreditCard, Tag 
} from 'lucide-react';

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

export default function KitchenPage() {
  const router = useRouter();
  const { store, loading: storeLoading } = useStore();
  
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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

  // Estados do Formulário de Pedido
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

  // Título dinâmico da aba com autoria
  useEffect(() => {
    const storeTitle = store?.name ? `${store.name} — Painel da Cozinha` : 'Painel da Cozinha';
    document.title = `${storeTitle} | Desenvolvido por Júlio Carnicelli`;
  }, [store?.name]);

  // Validação de Sessão
  useEffect(() => {
    async function checkUserSession() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
      }
    }
    checkUserSession();
  }, [router]);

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
    if (store?.id) {
      fetchCatalogProducts(store.id);
    }
  }, [store?.id, fetchCatalogProducts]);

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

  const fetchOrders = useCallback(async () => {
    if (!store?.id) return;
    setLoading(true);

    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        customers (name, phone),
        order_items (product_name, quantity, customization_details)
      `)
      .eq('store_id', store.id)
      .order('display_code', { ascending: true });

    if (error) {
      console.error('Erro ao buscar pedidos:', error);
    } else {
      setOrders((data as Order[]) || []);
    }
    setLoading(false);
  }, [store?.id]);

  useEffect(() => {
    if (!store?.id) return;
    
    fetchOrders();

    const channel = supabase
      .channel(`kitchen-store-${store.id}-realtime`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `store_id=eq.${store.id}`,
        },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [store?.id, fetchOrders]);

  async function handleAdvanceOrder(order: Order) {
    if (order.status === 'PENDING_PAYMENT') {
      const minPercent = store?.min_deposit_percent ?? 50;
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
    if (!store?.id) return;
    setSubmitting(true);

    try {
      const total = parseFloat(totalAmount) || 0;
      const deposit = parseFloat(depositAmount) || 0;

      let formattedAddress = null;
      if (deliveryType === 'DELIVERY') {
        formattedAddress = `${street}, ${number} - ${neighborhood} (CEP: ${cep}) ${complement ? `- ${complement}` : ''}`;
      }

      const { error } = await supabase.rpc('create_full_order', {
        p_store_id: store.id,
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
    setShowProductSuggestions(false);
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

  const activeMinPercent = store?.min_deposit_percent ?? 50;
  const numericTotal = parseFloat(totalAmount) || 0;
  const numericDeposit = parseFloat(depositAmount) || 0;
  const requiredDeposit = (numericTotal * activeMinPercent) / 100;
  const willBeConfirmed = numericTotal > 0 && numericDeposit >= requiredDeposit;

  const filteredProducts = catalogProducts.filter((p) =>
    p.name.toLowerCase().includes(productName.toLowerCase())
  );

  if (storeLoading) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-500 font-medium">Carregando painel da cozinha...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6 flex flex-col justify-between">
      <div>
        {/* Header Operacional */}
        <header className="mb-6 flex items-center justify-between bg-white p-4 rounded-xl shadow-xs border border-slate-200">
          <div className="flex items-center gap-3">
            {store?.logo_url ? (
              <img 
                src={store.logo_url} 
                alt={store.name} 
                className="w-12 h-12 rounded-lg object-cover border border-pink-200 shadow-xs" 
              />
            ) : (
              <div className="bg-pink-100 p-2.5 rounded-lg text-pink-600">
                <StoreIcon className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800">{store?.name || "Painel da Cozinha"}</h1>
                {store?.unit_type && (
                  <span className="text-[10px] bg-pink-50 text-pink-700 font-semibold px-2 py-0.5 rounded-full border border-pink-200">
                    {store.unit_type}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{store?.phone ? `Contato: ${store.phone}` : "Gestão de Pedidos"}</p>
            </div>
          </div>

          <div className="flex gap-2 items-center">
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-xs bg-pink-600 hover:bg-pink-700 text-white font-medium px-3 py-2 rounded-lg transition flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Novo Pedido
            </button>
            <button 
              onClick={fetchOrders} 
              className="text-xs bg-slate-800 text-white px-3 py-2 rounded-lg hover:bg-slate-700 transition cursor-pointer"
            >
              Atualizar Dados
            </button>
            <button
              onClick={handleLogout}
              title="Sair do Sistema"
              className="text-xs bg-red-50 hover:bg-red-100 text-red-600 p-2 rounded-lg transition border border-red-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Grid do Kanban */}
        {loading ? (
          <div className="text-center py-12 text-slate-500 font-medium">Carregando pedidos...</div>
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

      {/* RODAPÉ COM ASSINATURA */}
      <footer className="mt-12 py-4 border-t border-slate-200 text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>© {new Date().getFullYear()} SaaS Confeitarias — Todos os direitos reservados.</span>
        <span className="font-medium text-slate-600">Desenvolvido por Júlio Carnicelli</span>
      </footer>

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

      {/* MODAL DE NOVO PEDIDO */}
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

              <div className="grid grid-cols-3 gap-2">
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