import { useState } from "react";
import { DomEvent, type LatLngLiteral } from "leaflet";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

export interface DeliveryLocation extends LatLngLiteral {
  address: string;
}

interface LocationPickerProps {
  onConfirm: (location: DeliveryLocation) => void;
}

interface PickProps {
  onPick: (position: LatLngLiteral) => void;
}

interface NominatimReverseResponse {
  display_name?: string;
}

const cache = new Map<string, string>();
let lastCall = 0;

function roundToSixDecimals(num: number): number {
  return Math.round(num * 1e6) / 1e6;
}

async function getAddress({ lat, lng }: LatLngLiteral): Promise<string> {
  const key = `${roundToSixDecimals(lat).toFixed(6)},${roundToSixDecimals(lng).toFixed(6)}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  if (Date.now() - lastCall < 1000) throw new Error("Please wait a second");
  lastCall = Date.now();

  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
  );
  if (!res.ok) throw new Error("Address lookup failed");

  const data = (await res.json()) as NominatimReverseResponse;
  const address = data.display_name ?? "";
  cache.set(key, address);
  return address;
}

function ClickToPick({ onPick }: PickProps) {
  useMapEvents({ click: (e) => onPick(e.latlng) });
  return null;
}

function LocateButton({ onPick }: PickProps) {
  const map = useMap();
  const [locationError, setLocationError] = useState("");
  const [isLocating, setIsLocating] = useState(false);

  const handleSetLocationError = (message: string) => {
    setLocationError(message);
    setTimeout(() => setLocationError(""), 5000);
  };

  const locate = () => {
    setLocationError("");

    if (!window.isSecureContext) {
      handleSetLocationError(
        "Location access requires HTTPS. Open this page over a secure connection or tap the map instead.",
      );
      return;
    }

    if (!navigator.geolocation) {
      handleSetLocationError(
        "Location access isn't supported by this browser. Tap the map instead.",
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position: LatLngLiteral = {
          lat: roundToSixDecimals(coords.latitude),
          lng: roundToSixDecimals(coords.longitude),
        };
        setIsLocating(false);
        onPick(position);
        map.setView(position, 17);
      },
      (error) => {
        setIsLocating(false);
        switch (error.code) {
          case 1:
            handleSetLocationError(
              "Location access was denied. Allow it in your browser settings, then try again.",
            );
            break;
          case 2:
            handleSetLocationError(
              "Your device couldn't determine your location. Check its location services and try again.",
            );
            break;
          case 3:
            handleSetLocationError(
              "Location request timed out. Check your location services and try again.",
            );
            break;
          default:
            handleSetLocationError(
              "Couldn't get your location. Tap the map instead.",
            );
        }
      },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 },
    );
  };

  return (
    <>
      <button
        type="button"
        ref={(el) => {
          if (el) DomEvent.disableClickPropagation(el);
        }}
        onClick={locate}
        disabled={isLocating}
        className="min-h-11 rounded-full border border-ink/20 bg-white px-4 font-bold text-ink shadow-md transition hover:bg-cream disabled:cursor-not-allowed disabled:opacity-70"
        style={{ position: "absolute", top: 10, right: 10, zIndex: 1000 }}
      >
        {isLocating ? "Finding location..." : "Use my location"}
      </button>
      {locationError && (
        <p
          role="alert"
          style={{
            position: "absolute",
            top: 50,
            right: 10,
            zIndex: 1000,
            maxWidth: 280,
            margin: 0,
            padding: 8,
            background: "white",
            color: "#b91c1c",
          }}
        >
          {locationError}
        </p>
      )}
    </>
  );
}

export default function LocationPicker({ onConfirm }: LocationPickerProps) {
  const [position, setPosition] = useState<LatLngLiteral | null>(null);

  const confirm = async () => {
    if (!position) return;
    const address = await getAddress(position).catch(() => "");
    const location = {
      lat: roundToSixDecimals(position.lat),
      lng: roundToSixDecimals(position.lng),
      address,
    };
    onConfirm(location);
  };

  return (
    <>
      <MapContainer
        center={[27.7172, 85.324]}
        zoom={13}
        style={{ height: 400 }}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <ClickToPick onPick={setPosition} />
        <LocateButton onPick={setPosition} />
        {position && <CircleMarker center={position} radius={10} />}
      </MapContainer>
      <button
        type="button"
        disabled={!position}
        onClick={confirm}
        className="mt-4 min-h-13 w-full rounded-full bg-ink font-bold text-cream transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-ink/50 disabled:text-cream/70"
      >
        Confirm location
      </button>
    </>
  );
}
