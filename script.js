// API Configuration - Connect to your backend server
const API_BASE_URL = 'http://szxennofficialid.qoupayid.xyz:3531';

// Global Variables
let selectedPackage = null;
let currentOrderId = null;
let paymentInterval = null;
let timerInterval = null;
let timeLeft = 300;

// Load packages on page load
document.addEventListener('DOMContentLoaded', () => {
    loadPackages();
    
    const usernameInput = document.getElementById('username');
    const orderBtn = document.getElementById('orderBtn');
    
    usernameInput.addEventListener('input', () => {
        validateForm();
    });
    
    orderBtn.addEventListener('click', createOrder);
});

// Load packages from backend API
async function loadPackages() {
    const grid = document.getElementById('packageGrid');
    grid.innerHTML = '<div class="loading-text">Memuat paket...</div>';
    
    try {
        const response = await fetch(`${API_BASE_URL}/api/packages`);
        const packages = await response.json();
        
        grid.innerHTML = '';
        
        const packageOrder = ['1gb', '2gb', '3gb', '4gb', '5gb', '6gb', '7gb', '8gb', '9gb', '10gb', 'unlimited'];
        
        packageOrder.forEach(key => {
            if (packages[key]) {
                const pkg = packages[key];
                const item = document.createElement('div');
                item.className = 'package-item';
                item.setAttribute('data-package', key);
                item.innerHTML = `
                    <div class="package-name">${pkg.label}</div>
                    <div class="package-price">${pkg.priceFormatted}</div>
                    <div class="package-desc">${pkg.ram === '0' ? 'Unlimited Resources' : pkg.ram + 'MB RAM'}</div>
                `;
                item.onclick = () => selectPackage(key, item);
                grid.appendChild(item);
            }
        });
    } catch (error) {
        console.error('Error loading packages:', error);
        grid.innerHTML = '<div class="loading-text">Gagal memuat paket. Pastikan backend berjalan.</div>';
    }
}

// Select package
function selectPackage(packageKey, element) {
    selectedPackage = packageKey;
    
    document.querySelectorAll('.package-item').forEach(item => {
        item.classList.remove('active');
    });
    
    element.classList.add('active');
    validateForm();
    
    const username = document.getElementById('username').value;
    if (username && username.length >= 3) {
        updateOrderDetail();
    }
}

// Validate form
function validateForm() {
    const username = document.getElementById('username').value;
    const orderBtn = document.getElementById('orderBtn');
    const orderDetail = document.getElementById('orderDetail');
    
    if (username && selectedPackage && username.length >= 3) {
        orderBtn.disabled = false;
        updateOrderDetail();
        orderDetail.style.display = 'block';
    } else {
        orderBtn.disabled = true;
        if (!selectedPackage && orderDetail.style.display === 'block') {
            orderDetail.style.display = 'none';
        }
    }
}

// Update order detail display
async function updateOrderDetail() {
    const username = document.getElementById('username').value;
    if (!username || !selectedPackage) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/api/packages`);
        const packages = await response.json();
        const pkg = packages[selectedPackage];
        
        if (pkg) {
            document.getElementById('totalPayment').textContent = pkg.priceFormatted;
            document.getElementById('packageName').textContent = pkg.label;
            document.getElementById('displayUsername').textContent = username;
        }
    } catch (error) {
        console.error('Error updating order detail:', error);
    }
}

// Create order
async function createOrder() {
    const username = document.getElementById('username').value;
    
    if (!username || !selectedPackage) {
        alert('Harap lengkapi username dan pilih paket!');
        return;
    }
    
    const orderBtn = document.getElementById('orderBtn');
    const originalText = orderBtn.innerHTML;
    orderBtn.disabled = true;
    orderBtn.innerHTML = '⏳ Membuat order...';
    
    try {
        const response = await fetch(`${API_BASE_URL}/api/create-order`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: username,
                package: selectedPackage
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            currentOrderId = data.orderId;
            showQRModal(data);
            startPaymentCheck();
        } else {
            alert('Error: ' + data.error);
        }
    } catch (error) {
        console.error('Error creating order:', error);
        alert('Gagal membuat order. Pastikan backend berjalan.');
    } finally {
        orderBtn.disabled = false;
        orderBtn.innerHTML = originalText;
    }
}

// Show QRIS Modal
function showQRModal(data) {
    const modal = document.getElementById('qrisModal');
    const qrisImage = document.getElementById('qrisImage');
    const loading = document.getElementById('qrisLoading');
    
    loading.style.display = 'flex';
    qrisImage.src = data.qrisUrl;
    
    qrisImage.onload = () => {
        loading.style.display = 'none';
    };
    
    qrisImage.onerror = () => {
        loading.style.display = 'none';
        alert('Gagal memuat QRIS. Silakan coba lagi.');
    };
    
    timeLeft = 300;
    updateTimerDisplay();
    startTimer();
    
    document.getElementById('paymentStatus').innerHTML = '<div class="status-pending">⏳ Menunggu Pembayaran...</div>';
    modal.style.display = 'flex';
}

// Timer function
function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    
    timerInterval = setInterval(() => {
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            closeQRModal();
            alert('Waktu pembayaran habis! Silakan order ulang.');
        } else {
            timeLeft--;
            updateTimerDisplay();
        }
    }, 1000);
}

function updateTimerDisplay() {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    const timerElement = document.getElementById('timer');
    if (timerElement) {
        timerElement.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
}

// Check payment status
function startPaymentCheck() {
    if (paymentInterval) clearInterval(paymentInterval);
    
    paymentInterval = setInterval(async () => {
        if (!currentOrderId) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/api/check-payment/${currentOrderId}`);
            const data = await response.json();
            
            if (data.status === 'success') {
                clearInterval(paymentInterval);
                clearInterval(timerInterval);
                updatePaymentStatus('success');
                setTimeout(() => {
                    closeQRModal();
                    showSuccessModal(data.serverData);
                }, 1500);
            } else if (data.status === 'processing') {
                updatePaymentStatus('processing');
            } else if (data.status === 'failed') {
                clearInterval(paymentInterval);
                clearInterval(timerInterval);
                updatePaymentStatus('failed');
            }
        } catch (error) {
            console.error('Error checking payment:', error);
        }
    }, 4000);
}

function updatePaymentStatus(status) {
    const statusDiv = document.getElementById('paymentStatus');
    
    if (status === 'processing') {
        statusDiv.innerHTML = '<div class="status-pending">✅ Pembayaran terdeteksi! Sedang membuat server...</div>';
    } else if (status === 'success') {
        statusDiv.innerHTML = '<div class="status-success">🎉 Pembayaran Berhasil! Server sedang dibuat...</div>';
    } else if (status === 'failed') {
        statusDiv.innerHTML = '<div class="status-pending">❌ Pembayaran gagal. Silakan hubungi admin.</div>';
    }
}

// Show success modal
function showSuccessModal(serverData) {
    const modal = document.getElementById('successModal');
    const detailDiv = document.getElementById('successDetail');
    
    detailDiv.innerHTML = `
        <p><strong>👤 Username:</strong> <code>${serverData.username}</code></p>
        <p><strong>🔐 Password:</strong> <code>${serverData.password}</code></p>
        <p><strong>📧 Email:</strong> <code>${serverData.email}</code></p>
        <p><strong>🌐 Panel URL:</strong> <a href="${serverData.panelUrl}" target="_blank">${serverData.panelUrl}</a></p>
        <p><strong>🖥️ Server ID:</strong> <code>${serverData.serverId}</code></p>
        <p><strong>💾 Paket:</strong> <code>${serverData.serverLimit}</code></p>
        <hr>
        <p>⚠️ <strong>SIMPAN INFORMASI INI!</strong></p>
        <p>🔒 Ganti password setelah login pertama kali</p>
        <p>💬 Hubungi admin jika ada kendala</p>
    `;
    
    modal.style.display = 'flex';
    
    setTimeout(() => {
        resetOrder();
    }, 8000);
}

function resetOrder() {
    selectedPackage = null;
    currentOrderId = null;
    document.getElementById('username').value = '';
    document.getElementById('orderDetail').style.display = 'none';
    document.querySelectorAll('.package-item').forEach(item => {
        item.classList.remove('active');
    });
    document.getElementById('orderBtn').disabled = true;
}

// Close modals
function closeQRModal() {
    document.getElementById('qrisModal').style.display = 'none';
    if (timerInterval) clearInterval(timerInterval);
    if (paymentInterval) clearInterval(paymentInterval);
}

function closeSuccessModal() {
    document.getElementById('successModal').style.display = 'none';
    resetOrder();
}

// Close modals when clicking outside
window.onclick = (event) => {
    const qrisModal = document.getElementById('qrisModal');
    const successModal = document.getElementById('successModal');
    
    if (event.target === qrisModal) closeQRModal();
    if (event.target === successModal) closeSuccessModal();
}; 