export default function CameraStage({ tracker, children }) {
  return (
    <div>
      <div className="camera-stage">
        <div className="camera-image">
          <video ref={tracker.videoRef} playsInline muted aria-label="Live camera feed" />
          <canvas ref={tracker.canvasRef} aria-hidden="true" />
        </div>
        {tracker.status !== 'ready' && (
          <div className="camera-message" role="status">
            {tracker.status === 'loading' ? 'Loading hand tracker and camera…' : tracker.status === 'error' ? tracker.error : 'Camera is off'}
          </div>
        )}
        {children}
      </div>
      {tracker.status === 'ready' && tracker.feedback && (
        <p className="tracking-feedback" role="status">{tracker.feedback}</p>
      )}
    </div>
  );
}
