// ============================================
// Pallvi's Crochet — Orders Page (v3)
// Includes tracking details + Cancel Order
// ============================================

const TRACK_STEPS = ['Placed', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered'];

function escapeHtmlOrder(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}

async function renderOrders() {
  const container = document.getElementById('ordersContainer');
  if (!container) return;

  container.innerHTML = '<div class="loading">Loading orders...</div>';

  try {
    const orders = await api('/orders');

    if (!Array.isArray(orders) || orders.length === 0) {
      container.innerHTML = `
        <div class="empty-orders">
          <i class="fas fa-box-open"></i>
          <p>No orders yet.</p>
          <p><a href="shop.html" style="color:#b87c4b;font-weight:600;">Start shopping →</a></p>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map(o => {
      const orderId = o.id ?? o._id;
      const status = o.orderStatus || o.order_status || 'Placed';
      const statusIndex = TRACK_STEPS.indexOf(status);
      const isCancelled = status === 'Cancelled';
      const canCancel = ['Placed', 'Confirmed'].includes(status);
      const courier = o.courierName || o.courier_name || '';
      const trackingNo = o.trackingNumber || o.tracking_number || '';
      const eta = o.estimatedDelivery || o.estimated_delivery || '';

      const trackHtml = isCancelled
        ? `<div class="order-cancelled-banner">
             <i class="fas fa-times-circle"></i> This order has been cancelled
           </div>`
        : `<div class="tracking-bar">
             ${TRACK_STEPS.map((step, i) => `
               <div class="track-step ${i <= statusIndex ? 'done' : ''} ${i === statusIndex ? 'active' : ''}">
                 <div class="track-dot">${i <= statusIndex ? '<i class="fas fa-check"></i>' : i + 1}</div>
                 <div class="track-label">${step}</div>
               </div>
             `).join('')}
           </div>`;

      const trackingInfo = (courier || trackingNo || eta) ? `
        <div class="tracking-details-box">
          <h4><i class="fas fa-shipping-fast"></i> Tracking Details</h4>
          <div class="tracking-grid">
            ${courier ? `<div><small>Courier</small><strong>${escapeHtmlOrder(courier)}</strong></div>` : ''}
            ${trackingNo ? `<div><small>Tracking Number</small><strong>${escapeHtmlOrder(trackingNo)}</strong></div>` : ''}
            ${eta ? `<div><small>Estimated Delivery</small><strong>${escapeHtmlOrder(eta)}</strong></div>` : ''}
          </div>
        </div>
      ` : '';

      const date = new Date(o.createdAt || o.created_at || Date.now()).toLocaleString('en-IN', {
        dateStyle: 'medium', timeStyle: 'short'
      });

      const items = Array.isArray(o.items) ? o.items : [];

      return `
        <div class="order-card ${isCancelled ? 'cancelled' : ''}" data-order-id="${orderId}">
          <div class="order-header">
            <div>
              <div class="order-id">#${String(orderId).padStart(6, '0')}</div>
              <div class="order-date">${date}</div>
            </div>
            <span class="order-status ${status.toLowerCase()}">${escapeHtmlOrder(status)}</span>
          </div>

          ${trackHtml}
          ${trackingInfo}

          <div class="order-items">
            ${items.map(i => `
              <div class="order-item">
                <span>
                  ${i.image_url
                    ? `<img src="http://localhost:5000${i.image_url}" alt="">`
                    : `<i class="fas ${i.icon || 'fa-crochet'}"></i>`}
                  ${escapeHtmlOrder(i.name)} × ${i.quantity}
                </span>
                <span>₹${i.price * i.quantity}</span>
              </div>
            `).join('')}
          </div>

          <div class="order-footer">
            <span><i class="fas fa-truck"></i> ${escapeHtmlOrder(o.address)}</span>
            <span><i class="fas fa-clock"></i> ${escapeHtmlOrder(o.deliveryTime || o.delivery_time || '')}</span>
            <span><i class="fas fa-credit-card"></i> ${escapeHtmlOrder(o.paymentMethod || o.payment_method || 'COD')}</span>
            <span class="order-total">Total: ₹${o.total ?? 0}</span>
          </div>

          ${canCancel ? `
            <div class="order-actions">
              <button class="btn-cancel-order" data-order-id="${orderId}">
                <i class="fas fa-times"></i> Cancel Order
              </button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    container.querySelectorAll('.btn-cancel-order').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.orderId;
        if (!confirm('Cancel this order? Stock will be restored.')) return;

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Cancelling...';

        try {
          await api(`/orders/${id}/cancel`, { method: 'PUT' });
          if (typeof refreshCartCount === 'function') await refreshCartCount();
          renderOrders();
        } catch (err) {
          alert(err.message || 'Could not cancel order');
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-times"></i> Cancel Order';
        }
      });
    });

  } catch (err) {
    console.error('Orders load error:', err);
    container.innerHTML = `
      <div class="empty-orders">
        <i class="fas fa-lock"></i>
        <p>Please <a href="login.html">login</a> to view your orders.</p>
      </div>
    `;
  }
}