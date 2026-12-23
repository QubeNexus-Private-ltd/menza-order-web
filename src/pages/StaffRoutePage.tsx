import React, { useState } from 'react';
import StaffView from '../components/StaffView';
import RestaurantQrModal from '../components/RestaurantQrModal';
import * as api from '../services/api';
import { useMarketplace } from '../context/MarketplaceContext';

export default function StaffRoutePage() {
  const { catalog, showToast, loadRestaurantCatalog } = useMarketplace();
  const [staffUser, setStaffUser] = useState<any>(null);
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState<any>(null);
  const [tables, setTables] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const handleRefreshData = async (restId = selectedRestaurant?.id || catalog?.restaurantId || 1) => {
    try {
      const [tbls, allOrds, menuItems] = await Promise.all([
        api.getTables(restId),
        api.getAllOrders(),
        api.getItems(restId),
      ]);
      setTables(Array.isArray(tbls) ? tbls : []);
      setOrders(Array.isArray(allOrds) ? allOrds : []);
      setItems(Array.isArray(menuItems) ? menuItems : []);
    } catch {}
  };

  const handleStaffLogin = async (mobile: string, otp: string) => {
    const res = await api.loginWithOtp(mobile, otp);
    setStaffUser(res?.user || res);
    const list = await api.getMyRestaurants();
    setRestaurants(Array.isArray(list) ? list : []);
    if (Array.isArray(list) && list.length > 0) {
      setSelectedRestaurant(list[0]);
      await handleRefreshData(list[0].id);
    }
    showToast('Staff signed in successfully.', 'success');
    return res;
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <StaffView
        staffUser={staffUser}
        restaurants={restaurants}
        selectedRestaurant={selectedRestaurant}
        catalog={catalog}
        onSelectRestaurant={(rest) => {
          setSelectedRestaurant(rest);
          const encId = api.encryptRestaurantId(rest.id);
          void loadRestaurantCatalog(encId);
          void handleRefreshData(rest.id);
        }}
        onGenerateOtp={api.generateOtp}
        onLogin={handleStaffLogin}
        tables={tables}
        orders={orders}
        items={items}
        onUpdateTableStatus={async (tableId, status) => {
          await api.updateTableStatus(tableId, status);
          await handleRefreshData();
        }}
        onSettleTable={async (tableId) => {
          await api.settleTable(tableId);
          await handleRefreshData();
        }}
        onUpdateOrderStatus={async (orderId, status, handoverOtp) => {
          await api.updateOrderStatus(orderId, status, { handoverOtp });
          await handleRefreshData();
        }}
        onUpdateKitchenStatus={async (orderId, status) => {
          await api.updateKitchenOrderStatus(orderId, status);
          await handleRefreshData();
        }}
        onAddItemToOrder={async (orderIdOrPayload: any, itemId: any, qty: any, amount: any) => {
          if (typeof orderIdOrPayload === 'object') {
            await api.placeOrder({ ...orderIdOrPayload, restaurantId: selectedRestaurant?.id || 1 });
          } else {
            await api.addItemToOrder(orderIdOrPayload, itemId, qty, amount);
          }
          await handleRefreshData();
        }}
        onRefreshData={handleRefreshData}
        onOpenQrGenerator={() => setQrModalOpen(true)}
      />

      <RestaurantQrModal
        visible={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        catalog={catalog}
        restaurantName={selectedRestaurant?.restaurantName || catalog?.restaurantName || 'Menza Restaurant'}
        activeTable={null}
        tables={tables}
      />
    </div>
  );
}
