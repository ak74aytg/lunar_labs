import { Alert } from 'react-native';

/** Does something only after the user agrees. [action] names it on the button. */
export function confirm({
  title,
  message,
  action,
  destructive = false,
  onConfirm,
}: {
  title: string;
  message: string;
  action: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: action,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
}
