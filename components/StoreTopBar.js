import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

// Simple store header bar (title + cart button). Previously an empty file.
const StoreTopBar = ({ title = 'Healthcare Store', onCartPress, cartCount = 0 }) => (
    <View style={styles.bar}>
        <Text style={styles.title}>{title}</Text>
        <TouchableOpacity style={styles.cartBtn} onPress={onCartPress} accessibilityLabel="Open cart">
            <Icon name="cart-outline" size={22} color="#0277BD" />
            {cartCount > 0 && (
                <View style={styles.badge}>
                    <Text style={styles.badgeText}>{cartCount}</Text>
                </View>
            )}
        </TouchableOpacity>
    </View>
);

const styles = StyleSheet.create({
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff' },
    title: { fontSize: 20, fontWeight: '700', color: '#333' },
    cartBtn: { padding: 6 },
    badge: { position: 'absolute', top: 0, right: 0, backgroundColor: '#E85598', borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});

export default StoreTopBar;
