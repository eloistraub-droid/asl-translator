export function describeHandTracking(hands, previousCount, expectedHands, expectedSide) {
  if (hands.length < previousCount) return 'Tracking was interrupted. Keep your whole hand in view and repeat the movement a little slower.';
  if (!hands.length) return 'I can’t see a hand yet. Show your whole hand, including your fingertips.';
  if (expectedHands === 1 && hands.length > 1) return 'Show just your signing hand for fingerspelling.';
  if (expectedSide && hands.length === 1 && hands[0].handedness !== 'Unknown' && hands[0].handedness !== expectedSide) {
    return `The tracker sees your ${hands[0].handedness.toLowerCase()} hand. Show your ${expectedSide.toLowerCase()} hand or change the hand setting.`;
  }

  for (const { landmarks } of hands) {
    if (landmarks.some(({ x, y }) => x < 0.04 || x > 0.96 || y < 0.04 || y > 0.96)) {
      return 'Your fingertips or wrist are close to the camera edge. Leave room for the whole movement.';
    }
  }
  for (const { landmarks } of hands) {
    const xs = landmarks.map(({ x }) => x);
    const ys = landmarks.map(({ y }) => y);
    if (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 0.1) {
      return 'Your hand looks small in the frame. Move a little closer while keeping the whole movement visible.';
    }
  }
  return hands.length === 1 ? 'One hand detected.' : 'Two hands detected.';
}
