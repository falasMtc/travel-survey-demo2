// TableauEmbed.jsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { buildTableauUrl } from '../config/menuConfig';
import { clients } from '../config/menuConfig';
import { showClientList } from '../config/menuConfig';
import { useClientId } from '../config/menuConfig';
import { tableauConfig } from '../config/menuConfig';

const TableauEmbed = ({ onDashboardDataChange }) => {
  const vizRef = useRef(null);
  const tableauVizRef = useRef(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const embedId = searchParams.get('embedId');
  const clientId = searchParams.get('clientId');
  const tabName = searchParams.get('tab');
  
  const [selectedClient, setSelectedClient] = useState('');

  //const BASE_URL = 'https://us-west-2b.online.tableau.com/t/bayareametro/views/BayPassExternalUsage_17589041448360';

  // Tab name to URL mapping
  // const tabMapping = {
  //   'Overview': 'ExternalOverview',
  //   'Trips by Operator': 'ExternalTripsbyOperator',
  //   'Trips by Time': 'ExternalTripsTimecharts',
  //   'Histogram and Transfers': 'TransfersRanked'
  // };

  

  // Set dropdown to match URL clientId on load
  useEffect(() => {
    if (clientId) {
      setSelectedClient(clientId);
    }
  }, [clientId]);

  const handleClientChange = async (newClientId) => {
    setSelectedClient(newClientId);
    
    // Update parameter in existing viz if available
    if (tableauVizRef.current && newClientId) {
      const selectedClientData = clients.find(client => client.id === newClientId);
      if (selectedClientData) {
        try {
          await tableauVizRef.current.workbook.changeParameterValueAsync('Displayed Institution', selectedClientData.name);
          console.log("Parameter updated:", selectedClientData.name);
        } catch (error) {
          console.error('Error changing parameter:', error);
        }
      }
    }
    
    // Update URL with new clientId
    const params = new URLSearchParams(searchParams);
    params.set('clientId', newClientId);
    const newUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, '', newUrl);
  };
  
  


// Show access denied if no clientId
if (!clientId || !embedId) {
  return (
    <div className="access-denied">
      <div className="access-denied-content">
        <div className="access-denied-icon">🚫</div>
        <h2>Access Denied</h2>
        <p>You don't have access to this dashboard.</p>
        <p>Please contact <strong>Kenji Anzai</strong> at <a href="mailto:kanzai@bayareametro.gov">kanzai@bayareametro.gov</a> for access.</p>
      </div>
      <style jsx>{`
        .access-denied {
          width: 100%;
          height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f8f9fa;
        }
        .access-denied-content {
          text-align: center;
          padding: 3rem;
          background: white;
          border-radius: 12px;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
          max-width: 500px;
          margin-top: -30vh;
        }
        .access-denied-icon {
          font-size: 4rem;
          margin-bottom: 1.5rem;
        }
        h2 {
          color: #dc2626;
          margin-bottom: 1rem;
          font-size: 1.875rem;
        }
        p {
          color: #4b5563;
          margin-bottom: 1rem;
          line-height: 1.6;
        }
        a {
          color: #3b82f6;
          text-decoration: none;
        }
        a:hover {
          text-decoration: underline;
        }
      `}</style>
    </div>
  );
}

useEffect(() => {
  if (!embedId) {
    console.error('embedId is required in URL parameters');
    return;
  }


    const initializeViz = async () => {
      try {
        if (vizRef.current) {
          vizRef.current.innerHTML = `
            <div class="loading-container">
              <svg class="loading-spinner" viewBox="0 0 50 50">
                <circle cx="25" cy="25" r="20" fill="none" stroke="#3b82f6" stroke-width="4" />
              </svg>
              <div class="loading-text">Loading visualization...</div>
            </div>
          `;
        }

        const response = await fetch(
          `https://jsapi.mtcanalytics.org:11000/embed/tableau/${embedId}?clientId=${clientId}`,
          {
            headers: {
              'Cache-Control': 'no-cache',
              'Pragma': 'no-cache'
            }
          }
        );

        if (!response.ok) {
          throw new Error('Failed to fetch Tableau URL and token');
        }

        const data = await response.json();
        const { url, token, name } = data;

        if (onDashboardDataChange) {
          onDashboardDataChange(name);
        }

        await loadTableauScript();

        if (vizRef.current) {
          vizRef.current.innerHTML = '';
        }

        const vizElement = document.createElement('tableau-viz');
        
        // Map tab name to URL or use direct URL if not in mapping
        const selectedTab = tableauConfig.views[tabName] || tabName || 'ExternalOverview';
        console.log('selected tab = ', tableauConfig.views[tabName]);
        const finalUrl = buildTableauUrl(selectedTab);//`${BASE_URL}/${selectedTab}`;
        console.log('buildTableauUrl ', finalUrl);
        const urlWithParam = new URL(finalUrl);
        const selectedClientData = clients.find(client => client.id === clientId);
        
        // Add parameter for non-MTC clients
        if (selectedClientData && clientId !== 'mtc001') {
          urlWithParam.searchParams.set('Displayed%20Institution', selectedClientData.name);
        }
        
        console.log('Final Tableau URL:', urlWithParam.toString());
        vizElement.setAttribute('src', urlWithParam.toString());
        vizElement.setAttribute('token', token);
        vizElement.setAttribute('toolbar', 'hidden');
        vizElement.setAttribute('hide-tabs', 'false');

        vizElement.addEventListener('firstinteractive', async () => {
          tableauVizRef.current = vizElement;
          const workbook = vizElement.workbook;
          console.log(workbook);
          console.log('Tableau viz ready');
          
          // Set initial parameter from URL (skip for MTC)
          if (clientId && clientId !== 'mtc001') {
            const selectedClientData = clients.find(client => client.id === clientId);
            if (selectedClientData) {
              try {
                await vizElement.workbook.changeParameterValueAsync('Displayed Institution', selectedClientData.name);
                console.log("Initial parameter set:", selectedClientData.name);
              } catch (error) {
                console.error('Error setting initial parameter:', error);
              }
            }
          }

          // Listen for tab switches using string event name as fallback
          const tabSwitchEvent = window.tableau?.TableauEventName?.TAB_SWITCHED || 'tabswitched';
          vizElement.addEventListener(tabSwitchEvent, async (event) => {
            console.log('Tab switched event fired:', event.detail);
          
            const currentParams = new URLSearchParams(window.location.search);
            const currentClientId = currentParams.get('clientId');
          
            if (currentClientId && currentClientId !== 'mtc001') {
              const selectedClientData = clients.find(client => client.id === currentClientId);
              if (selectedClientData) {
                setTimeout(async () => {
                  try {
                    await vizElement.workbook.changeParameterValueAsync(
                      'Displayed Institution',
                      selectedClientData.name
                    );
                    console.log('Parameter reapplied after tab switch:', selectedClientData.name);
                  } catch (error) {
                    console.error('Error reapplying parameter:', error);
                  }
                }, 500);
              }
            }
          });

          // For debugging: Log all available events and the viz object.
          console.log('VizElement:', vizElement);
          console.log('Available Tableau events:', window.tableau?.TableauEventName);
          window.debugViz = vizElement; // Make accessible in console
          
        });
        

        if (vizRef.current) {
          vizRef.current.appendChild(vizElement);
        }

      } catch (error) {
        console.error('Error initializing Tableau viz:', error);
        if (vizRef.current) {
          vizRef.current.innerHTML = `
            <div class="error-container">
              <div class="error-icon">⚠️</div>
              <div class="error-message">
                Failed to load dashboard. Please try refreshing the page.
                <div class="error-details">${error.message}</div>
              </div>
              <button class="retry-button" onclick="window.location.reload()">Retry</button>
            </div>
          `;
        }
      }
    };

    const loadTableauScript = () => {
      return new Promise((resolve, reject) => {
        if (window.tableau) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://public.tableau.com/javascripts/api/tableau.embedding.3.latest.min.js';
        script.type = 'module';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Tableau script'));
        document.body.appendChild(script);
      });
    };

    initializeViz();

    return () => {
      if (vizRef.current) {
        vizRef.current.innerHTML = '';
      }
      tableauVizRef.current = null;
    };
  }, [embedId, clientId, tabName, onDashboardDataChange]);

  return (
    <div className="tableau-wrapper">
      {showClientList === true && clientId === 'mtc001' && (
        <div className="client-selector">
          <label htmlFor="client-select">Institution:</label>
          <select 
            id="client-select"
            value={selectedClient} 
            onChange={(e) => handleClientChange(e.target.value)}
          >
            <option value="">Select Institution</option>
            {clients.map(client => (
              <option key={client.id} value={client.id}>{client.name}</option>
            ))}
          </select>
        </div>
      )}
      
      <div ref={vizRef} className="tableau-container">
        <style jsx global>{`
          .tableau-wrapper {
            width: 100%;
            height: 100%;
          }

          .client-selector {
            padding: 1rem;
            background: #f8f9fa;
            border-bottom: 1px solid #e9ecef;
            display: flex;
            align-items: center;
            gap: 0.75rem;
          }

          .client-selector label {
            font-weight: 500;
            color: #495057;
          }

          .client-selector select {
            padding: 0.5rem 0.75rem;
            border: 1px solid #ced4da;
            border-radius: 4px;
            background: white;
            font-size: 0.875rem;
            min-width: 200px;
          }

          .tableau-container {
            width: 100%;
            height: ${clientId === 'mtc001' ? 'calc(100% - 60px)' : '100%'};
            min-height: 600px;
            position: relative;
            background: white;
            overflow: hidden;
          }

          .loading-container {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 1.5rem;
            padding: 2rem;
          }

          .loading-spinner {
            width: 50px;
            height: 50px;
            animation: rotate 2s linear infinite;
          }

          .loading-spinner circle {
            stroke-linecap: round;
            animation: dash 1.5s ease-in-out infinite;
          }

          .loading-text {
            color: #4b5563;
            font-size: 1.125rem;
            font-weight: 500;
            animation: pulse 1.5s ease-in-out infinite;
          }

          .error-container {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            text-align: center;
            padding: 2rem;
            background: white;
            border-radius: 12px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
            max-width: 400px;
            width: 90%;
          }

          .error-icon {
            font-size: 2.5rem;
            margin-bottom: 1rem;
          }

          .error-message {
            color: #4b5563;
            margin-bottom: 1.5rem;
          }

          .error-details {
            color: #ef4444;
            font-size: 0.875rem;
            margin-top: 0.5rem;
          }

          .retry-button {
            background-color: #3b82f6;
            color: white;
            padding: 0.75rem 1.5rem;
            border-radius: 6px;
            border: none;
            font-weight: 500;
            cursor: pointer;
            transition: background-color 0.2s;
          }

          .retry-button:hover {
            background-color: #2563eb;
          }

          @keyframes rotate {
            100% { transform: rotate(360deg); }
          }

          @keyframes dash {
            0% { stroke-dasharray: 1, 150; stroke-dashoffset: 0; }
            50% { stroke-dasharray: 90, 150; stroke-dashoffset: -35; }
            100% { stroke-dasharray: 90, 150; stroke-dashoffset: -124; }
          }

          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
          }
        `}</style>
      </div>
    </div>
  );
};

export default TableauEmbed;