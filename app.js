// ============================================
// CONFIGURATION
// ============================================

// IMPORTANT: Replace this URL with your deployed Google Apps Script URL
// After deploying GAS, copy the URL and paste it here
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbz_v8MYLUtpWpF6InK2bS5aaRWrB_hAVmoHVllGrmVMbtjWlyKRFD8yNBUsHjf_1bc5/exec';

// Example: const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbxxxxxx/exec';

// ============================================
// STATE
// ============================================
let currentMode = null;
let uploadedCsvBase64 = null;
let uploadedCsvName = null;
let lastVerticalData = null;
let campaignsList = [];

// ============================================
// API FUNCTIONS
// ============================================

async function apiCall(action, params = {}) {
  try {
    // Build URL with action parameter
    let url = `${GAS_API_URL}?action=${action}`;

    // For simple GET-like operations, add params to URL
    if (action === 'getClientList') {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
      });
      return await response.json();
    }

    if (action === 'getClientData') {
      url += `&clientId=${encodeURIComponent(params.clientId)}`;
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
      });
      return await response.json();
    }

    // For saveRequest, use POST with form data to avoid CORS preflight
    if (action === 'saveRequest') {
      const formData = new URLSearchParams();
      formData.append('payload', JSON.stringify(params));

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        body: formData,
      });
      return await response.json();
    }

    throw new Error('Unknown action: ' + action);
  } catch (error) {
    console.error('API call failed:', error);
    throw error;
  }
}

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', function() {
  loadCampaigns();
  setupEventListeners();
});

async function loadCampaigns() {
  try {
    showLoading();
    const list = await apiCall('getClientList');
    campaignsList = list;
    populateCampaigns(list);
  } catch (error) {
    showError('Failed to load campaigns. Please refresh the page.');
    console.error('Failed to load campaigns:', error);
  } finally {
    hideLoading();
  }
}

function populateCampaigns(list) {
  ['campaignSelectNew', 'campaignSelectNurture'].forEach(id => {
    const select = document.getElementById(id);
    select.innerHTML = '<option value="">Select a campaign</option>';
    list.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.client_id;
      opt.textContent = item.campaign_name;
      select.appendChild(opt);
    });
  });
}

function setupEventListeners() {
  // Campaign select change handlers
  document.getElementById('campaignSelectNew').addEventListener('change', () => loadClientData('New'));
  document.getElementById('campaignSelectNurture').addEventListener('change', () => loadClientData('Nurture'));

  // Cost auto calculation
  document.getElementById('requestedLeadsNew').addEventListener('input', function() {
    const cost = ((Number(this.value) || 0) * 0.50).toFixed(2);
    document.getElementById('estimatedCostNew').value = cost;
  });

  document.getElementById('requestedLeadsNurture').addEventListener('input', function() {
    const cost = ((Number(this.value) || 0) * 0.30).toFixed(2);
    document.getElementById('estimatedCostNurture').value = cost;
  });

  // CSV file loader
  document.getElementById('csvFile').addEventListener('change', function() {
    const file = this.files[0];
    if (!file) return;

    uploadedCsvName = file.name;

    const reader = new FileReader();
    reader.onload = (e) => {
      uploadedCsvBase64 = e.target.result.split(',')[1];
    };
    reader.readAsDataURL(file);
  });
}

// ============================================
// NAVIGATION
// ============================================

function chooseMode(mode) {
  currentMode = mode;
  document.getElementById('landingSection').style.display = 'none';
  document.getElementById('newLeadsSection').style.display = mode === 'new' ? 'block' : 'none';
  document.getElementById('nurtureSection').style.display = mode === 'nurture' ? 'block' : 'none';
}

function backToLanding() {
  document.getElementById('newLeadsSection').style.display = 'none';
  document.getElementById('nurtureSection').style.display = 'none';
  document.getElementById('landingSection').style.display = 'block';
  currentMode = null;
}

function resetToStart() {
  // Hide completed screen
  document.getElementById('completedScreen').style.display = 'none';

  // Hide form sections
  document.getElementById('newLeadsSection').style.display = 'none';
  document.getElementById('nurtureSection').style.display = 'none';

  // Show landing section
  document.getElementById('landingSection').style.display = 'block';

  // Reset form values
  document.getElementById('campaignSelectNew').value = '';
  document.getElementById('campaignSelectNurture').value = '';
  document.getElementById('clientIdNew').value = '';
  document.getElementById('clientIdNurture').value = '';
  document.getElementById('requestedLeadsNew').value = '';
  document.getElementById('requestedLeadsNurture').value = '';
  document.getElementById('estimatedCostNew').value = '';
  document.getElementById('estimatedCostNurture').value = '';
  document.getElementById('approverEmailNew').value = '';
  document.getElementById('approverEmailNurture').value = '';
  document.getElementById('submittedByNew').value = '';
  document.getElementById('submittedByNurture').value = '';

  // Reset ICP fields
  document.getElementById('lastVertJobTitles').value = '';
  document.getElementById('lastVertIndustry').value = '';
  document.getElementById('lastVertRevenue').value = '';
  document.getElementById('lastVertCompanySize').value = '';
  document.getElementById('lastVertExclusions').value = '';
  document.getElementById('icpJobTitles').value = '';
  document.getElementById('icpIndustry').value = '';
  document.getElementById('icpRevenue').value = '';
  document.getElementById('icpCompanySize').value = '';
  document.getElementById('icpExclusions').value = '';

  // Reset checkbox
  document.getElementById('useSameVerticalCheckbox').checked = false;
  document.getElementById('icpForRequestBox').classList.remove('disabled-section');

  // Reset CSV
  document.getElementById('csvFile').value = '';
  uploadedCsvBase64 = null;
  uploadedCsvName = null;

  // Reset state
  currentMode = null;
  lastVerticalData = null;
}

// ============================================
// LOAD CLIENT DATA
// ============================================

async function loadClientData(mode) {
  const select = document.getElementById('campaignSelect' + mode);
  if (!select.value) return;

  try {
    showLoading();
    const data = await apiCall('getClientData', { clientId: select.value });

    document.getElementById('clientId' + mode).value = data.client_id;

    if (mode === 'New') {
      // Parse and display Last Verticals Used
      lastVerticalData = null;
      try {
        lastVerticalData = JSON.parse(data.last_vertical_used || '{}');
      } catch (e) {
        lastVerticalData = {};
      }

      document.getElementById('lastVertJobTitles').value = lastVerticalData.job_titles || '';
      document.getElementById('lastVertIndustry').value = lastVerticalData.industry || '';
      document.getElementById('lastVertRevenue').value = lastVerticalData.revenue || '';
      document.getElementById('lastVertCompanySize').value = lastVerticalData.company_size || '';
      document.getElementById('lastVertExclusions').value = lastVerticalData.exclusions || '';

      // Parse default ICP for editable fields
      let icp = {};
      try {
        icp = JSON.parse(data.default_icp || '{}');
      } catch (e) {
        icp = {};
      }

      document.getElementById('icpJobTitles').value = icp.job_titles || '';
      document.getElementById('icpIndustry').value = icp.industry || '';
      document.getElementById('icpRevenue').value = icp.revenue || '';
      document.getElementById('icpCompanySize').value = icp.company_size || '';
      document.getElementById('icpExclusions').value = icp.exclusions || '';

      // Reset checkbox state
      document.getElementById('useSameVerticalCheckbox').checked = false;
      document.getElementById('icpForRequestBox').classList.remove('disabled-section');
    }
  } catch (error) {
    showError('Failed to load client data. Please try again.');
    console.error('Failed to load client data:', error);
  } finally {
    hideLoading();
  }
}

// ============================================
// TOGGLE SAME VERTICAL
// ============================================

function toggleUseSameVertical() {
  const checkbox = document.getElementById('useSameVerticalCheckbox');
  const icpBox = document.getElementById('icpForRequestBox');

  if (checkbox.checked) {
    // Gray out the ICP for this request box and copy last vertical data
    icpBox.classList.add('disabled-section');

    if (lastVerticalData) {
      document.getElementById('icpJobTitles').value = lastVerticalData.job_titles || '';
      document.getElementById('icpIndustry').value = lastVerticalData.industry || '';
      document.getElementById('icpRevenue').value = lastVerticalData.revenue || '';
      document.getElementById('icpCompanySize').value = lastVerticalData.company_size || '';
      document.getElementById('icpExclusions').value = lastVerticalData.exclusions || '';
    }
  } else {
    // Enable the ICP for this request box
    icpBox.classList.remove('disabled-section');
  }
}

// ============================================
// SUMMARY POPUP
// ============================================

function openSummaryPopup() {
  const mode = currentMode;

  const campaignSelect = document.getElementById(mode === 'new' ? 'campaignSelectNew' : 'campaignSelectNurture');
  const leadsInput = document.getElementById(mode === 'new' ? 'requestedLeadsNew' : 'requestedLeadsNurture');
  const approverEmail = document.getElementById(mode === 'new' ? 'approverEmailNew' : 'approverEmailNurture').value.trim();
  const submittedBy = document.getElementById(mode === 'new' ? 'submittedByNew' : 'submittedByNurture').value.trim();

  const campaignName = campaignSelect.selectedOptions[0]?.textContent;
  const leads = Number(leadsInput.value);

  if (!campaignName || campaignName === 'Select a campaign') {
    alert('Please select a campaign.');
    return;
  }

  if (leads <= 0) {
    alert('Please enter the number of leads.');
    return;
  }

  if (!submittedBy) {
    alert('Please enter your email address in "Submitted by" field.');
    return;
  }

  if (!isValidEmail(submittedBy)) {
    alert('Please enter a valid email address in "Submitted by" field.');
    return;
  }

  if (!approverEmail) {
    alert('Please enter the approving person\'s email address.');
    return;
  }

  if (!isValidEmail(approverEmail)) {
    alert('Please enter a valid email address for the approving person.');
    return;
  }

  const rate = mode === 'new' ? 0.50 : 0.30;

  document.getElementById('summaryTitle').textContent =
    mode === 'new' ? 'Summary of Lead Pull Request' : 'Summary of Lead Nurture Request';
  document.getElementById('summaryCampaign').textContent = campaignName;
  document.getElementById('summaryLeads').textContent = leads;
  document.getElementById('summaryCost').textContent = '$' + (rate * leads).toFixed(2);

  document.getElementById('summaryPopup').style.display = 'flex';
}

function closeSummaryPopup() {
  document.getElementById('summaryPopup').style.display = 'none';
}

// ============================================
// SUBMIT REQUEST
// ============================================

async function submitRequest() {
  document.getElementById('summaryPopup').style.display = 'none';
  showLoading();

  const mode = currentMode;
  const rate = mode === 'new' ? 0.50 : 0.30;

  let payload = {
    request_type: mode === 'new' ? 'NEW_LEADS' : 'NURTURE_LEADS',
    cost_per_lead: rate
  };

  if (mode === 'new') {
    payload.client_id = document.getElementById('clientIdNew').value;
    payload.campaign_name = document.getElementById('campaignSelectNew').selectedOptions[0].textContent;
    payload.requested_leads = document.getElementById('requestedLeadsNew').value;
    payload.estimated_cost = document.getElementById('estimatedCostNew').value;
    payload.approver_email = document.getElementById('approverEmailNew').value;
    payload.submitted_by = document.getElementById('submittedByNew').value;

    // Check if using same vertical
    payload.use_same_vertical = document.getElementById('useSameVerticalCheckbox').checked;

    // Include ICP fields
    payload.icp_job_titles = document.getElementById('icpJobTitles').value;
    payload.icp_industry = document.getElementById('icpIndustry').value;
    payload.icp_revenue = document.getElementById('icpRevenue').value;
    payload.icp_company_size = document.getElementById('icpCompanySize').value;
    payload.icp_exclusions = document.getElementById('icpExclusions').value;

    // Also send last vertical used data for reference
    if (lastVerticalData) {
      payload.last_vertical_used = JSON.stringify(lastVerticalData);
    }
  } else {
    payload.client_id = document.getElementById('clientIdNurture').value;
    payload.campaign_name = document.getElementById('campaignSelectNurture').selectedOptions[0].textContent;
    payload.requested_leads = document.getElementById('requestedLeadsNurture').value;
    payload.estimated_cost = document.getElementById('estimatedCostNurture').value;
    payload.approver_email = document.getElementById('approverEmailNurture').value;
    payload.submitted_by = document.getElementById('submittedByNurture').value;
    payload.csv_base64 = uploadedCsvBase64;
    payload.csv_name = uploadedCsvName;

    if (!uploadedCsvBase64) {
      hideLoading();
      alert('Please upload a CSV file.');
      return;
    }
  }

  try {
    const result = await apiCall('saveRequest', payload);
    hideLoading();

    if (result.success) {
      document.getElementById('completedScreen').style.display = 'flex';
    } else {
      showError('Submission failed. Please try again.');
    }
  } catch (error) {
    hideLoading();
    showError('Submission failed: ' + error.message);
    console.error('Submission failed:', error);
  }
}

// ============================================
// LOADING & ERROR HANDLING
// ============================================

function showLoading() {
  document.getElementById('loadingOverlay').style.display = 'flex';
}

function hideLoading() {
  document.getElementById('loadingOverlay').style.display = 'none';
}

function showError(message) {
  document.getElementById('errorMessage').textContent = message;
  document.getElementById('errorScreen').style.display = 'flex';
}

function closeErrorScreen() {
  document.getElementById('errorScreen').style.display = 'none';
}

// ============================================
// VALIDATION HELPERS
// ============================================

function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}
