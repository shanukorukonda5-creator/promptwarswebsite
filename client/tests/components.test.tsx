import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LandingGate } from '../src/components/LandingGate';
import { KpiCard, ProvenanceTag, StatusBadge } from '../src/components/ui/Primitives';
import { SidebarLayout } from '../src/components/SidebarLayout';
import { FleetMissionsPage } from '../src/pages/FleetMissionsPage';
import type { EmergencyZone, Mission, Vehicle, Warehouse } from '../src/types/domain';

describe('ResQSwarm Frontend Components & Accessibility', () => {
  it('renders LandingGate with Resilience status and triggers entry callback', () => {
    const onEnter = vi.fn();
    render(
      <LandingGate
        onEnter={onEnter}
        resilienceModeLabel="Resilience Mode (Rule-Based AI)"
        peopleAffected={5000}
        activeMissions={6}
      />
    );
    expect(screen.getByText('ResQSwarm AI')).toBeInTheDocument();
    expect(screen.getByText('5,000')).toBeInTheDocument();
    expect(screen.getByText('Affected residents')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('enter-dashboard-btn'));
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('renders ProvenanceTag, StatusBadge, and KpiCard cleanly', () => {
    render(
      <div>
        <ProvenanceTag label="Live Data" />
        <StatusBadge value="pending_approval" />
        <KpiCard label="People Served" value={1680} hint="Coverage 84%" />
      </div>
    );
    expect(screen.getByText('Live Data')).toBeInTheDocument();
    expect(screen.getByText('Needs Approval')).toBeInTheDocument();
    expect(screen.getByText('1680')).toBeInTheDocument();
  });

  it('provides accessible navigation landmarks, skip link, and aria-current in SidebarLayout', () => {
    const onNavigate = vi.fn();
    render(
      <SidebarLayout
        activePage="swarm"
        onNavigate={onNavigate}
        pendingApprovals={4}
        resilienceLabel="Resilience Mode"
        weatherLabel="Simulated Data"
        socketConnected={true}
        onQuickActivateSwarm={vi.fn()}
        isActivating={false}
      >
        <div>Content</div>
      </SidebarLayout>
    );

    expect(screen.getByText('Skip to main content')).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('navigation', { name: 'Primary Command Navigation' })).toBeInTheDocument();
    expect(screen.getByTestId('nav-swarm')).toHaveAttribute('aria-current', 'page');
  });

  it('surfaces Human-in-the-Loop Dispatch Gate on FleetMissionsPage', () => {
    const missions: Mission[] = [
      {
        missionCode: 'MSN-TEST-1',
        incidentCode: 'INC-1',
        zoneCode: 'ZONE-A',
        zoneName: 'Bhavanipuram',
        priority: 'critical',
        priorityScore: 95,
        sourceType: 'warehouse',
        sourceCode: 'WH-1',
        sourceName: 'Central Depot',
        sourceLocation: { lat: 16.51, lng: 80.63 },
        destinationLocation: { lat: 16.52, lng: 80.6 },
        vehicleCode: 'VEH-1',
        vehicleName: 'Water Tanker 01',
        vehicleType: 'water_tanker',
        cargo: [{ category: 'drinking_water', quantity: 500 }],
        totalUnits: 500,
        estimatedCostInr: 9000,
        route: {
          waypoints: [{ lat: 16.51, lng: 80.63 }, { lat: 16.52, lng: 80.6 }],
          distanceKm: 5.2,
          estimatedMinutes: 15,
          riskScore: 25,
          routeSource: 'simulated_graph',
          safetyStatus: 'simulated_safe',
          confidenceLabel: 'Simulated',
          avoidedSegments: [],
        },
        status: 'pending_approval',
        progressPercent: 0,
        etaMinutes: 15,
        originalEtaMinutes: 15,
        peopleServedEstimate: 300,
        explainability: {
          decision: 'Dispatch Water Tanker 01',
          reasoning: 'Urgent water shortage',
          contributingAgents: ['Supply Chain Agent'],
          constraints: ['Human approval required'],
          alternativesConsidered: [],
          decisionMode: 'Rule-Based Decision',
        },
        disruptionHistory: [],
        dataSource: 'Simulated Data',
      },
    ];

    const vehicles: Vehicle[] = [
      {
        vehicleCode: 'VEH-2',
        name: 'Relief Truck 01',
        type: 'relief_truck',
        capacityUnits: 900,
        maxWeightKg: 5000,
        speedKmh: 40,
        currentLocation: { lat: 16.51, lng: 80.63, label: 'WH-1' },
        homeWarehouseCode: 'WH-1',
        status: 'available',
        assignedMissionCode: null,
        fuelPercent: 90,
        dataSource: 'Simulated Data',
      },
    ];

    const zones = [{ zoneCode: 'ZONE-A', name: 'Bhavanipuram' }] as unknown as EmergencyZone[];
    const warehouses = [{ warehouseCode: 'WH-1', name: 'Central Depot' }] as unknown as Warehouse[];

    render(
      <FleetMissionsPage
        vehicles={vehicles}
        missions={missions}
        zones={zones}
        warehouses={warehouses}
        onRefresh={vi.fn()}
        onToast={vi.fn()}
      />
    );

    expect(screen.getByText(/Human-in-the-Loop Dispatch Gate \(1 Pending Missions\)/)).toBeInTheDocument();
    expect(screen.getByTestId('approve-all-missions-btn')).toBeInTheDocument();
    expect(screen.getByText('Google Maps Route')).toBeInTheDocument();
  });
});
